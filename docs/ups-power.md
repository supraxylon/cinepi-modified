# UPS battery monitoring and safe shutdown

How the CinePi watches its UPS, warns when the battery is low, and shuts down cleanly before the battery dies.

Installed on `cinepi` on 2026-12-03. At that point the UPS had no batteries fitted, so everything involving a real battery or pulling the cable has only been tested in simulation. The checklist at the end covers what to verify once batteries are in.

## What the UPS looks like to the Pi

Read from the hardware; the UPS model was not confirmed.

| Signal | Where | Behaviour |
|---|---|---|
| Fuel gauge | I2C bus 1, address `0x36` (MAX1704x-type chip) | Reports cell voltage and charge percentage |
| External power present | GPIO 6 (pin 31) | Driven high by the UPS while cable power is present |
| Charge control | GPIO 16 (pin 36) | Leave untouched |

This matches the Geekworm X120x family of Pi 5 UPS boards. If yours is a different model, check its documentation for what GPIO 6 and GPIO 16 do.

> **Never drive GPIO 16 high.** While probing the board I enabled a pull-up on GPIO 16 and the Pi lost power instantly. With no batteries fitted, disabling the charger apparently drops the output. Nothing was damaged, but it was an unclean power cut.

With no batteries, the gauge still returns numbers (about 4.2 V and a drifting 15-30 %). They are meaningless until a battery is fitted.

## What the watchdog does

A service, `cinepi-power`, samples the UPS every 5 seconds.

| Condition | Action |
|---|---|
| Battery at or below 25 % or 3.55 V | Low-battery LED on (GPIO 25), `low` event |
| Battery at or below 10 % or 3.30 V | `critical` event |
| Critical **and** running on battery | LED blinks, then clean shutdown |
| Cable unplugged or plugged in | `ac-lost` / `ac-restored` event |

The clean shutdown asks Cinemate to stop recording, waits 4 seconds for the clip to close, syncs the disks and powers off.

## Protection against boot loops and false shutdowns

- **No shutdown while cable power is present.** A dead or missing battery never stops the camera from running on a cable.
- **No shutdown on a bad reading.** If the gauge cannot be read or returns an impossible value, the watchdog does nothing.
- **Conditions must persist.** Every state change needs three matching samples in a row (15 seconds), so a brief voltage dip under load is ignored.
- **Boot grace period.** For the first 120 seconds after boot, a critical battery only blinks the LED. This gives you time to see why and plug in a cable.
- **Emergency floor.** The one exception to the grace period: at 3.10 V or below on battery, it shuts down straight away, because an uncontrolled power cut is worse.
- **The Pi does not restart itself after a shutdown.** It stays off until the power button is pressed or power is re-applied, so a critical battery costs at most one boot and one shutdown per attempt.

If you power on in the field with a critical battery and no cable, expect: boot, blinking LED, shutdown after two minutes. Plugging in a cable during those two minutes cancels the shutdown.

## Wiring the low-battery LED

1. LED long leg to a 220-330 ohm resistor, then to GPIO 25 (physical pin 22).
2. LED short leg to GND (physical pin 20).

Test it without waiting for a low battery:

```bash
sudo cinepi-power led on
sudo cinepi-power led off
```

The running service will take the LED back within a second or so.

## Adding your own actions

Any executable file in `/etc/cinepi-power/hooks.d/` is run on every event, with the event name as its first argument.

| Event | When |
|---|---|
| `ac-lost` / `ac-restored` | Cable power removed / returned |
| `low` / `low-cleared` | Battery crossed the low threshold |
| `critical` / `critical-cleared` | Battery crossed the critical threshold |
| `shutdown` | Just before the clean shutdown starts |

Each hook also receives `$POWER_AC` (1 or 0), `$POWER_SOC` (percent) and `$POWER_VOLTS`. Hooks are killed after 20 seconds.

An example hook that writes each event to the system log is installed as `/etc/cinepi-power/hooks.d/10-log`:

```sh
#!/bin/sh
logger -t cinepi-power-hook "event=$1 ac=$POWER_AC soc=$POWER_SOC volts=$POWER_VOLTS"
```

## Settings

Edit `/etc/cinepi-power/cinepi-power.conf`, then run `sudo systemctl restart cinepi-power`.

| Setting | Default | Meaning |
|---|---|---|
| `low_soc` / `low_volts` | 25 / 3.55 | Low when at or below either value |
| `crit_soc` / `crit_volts` | 10 / 3.30 | Critical when at or below either value |
| `emergency_volts` | 3.10 | Immediate shutdown on battery, ignoring the grace period |
| `boot_grace` | 120 | Seconds after boot before a battery shutdown is allowed |
| `interval` / `samples` | 5 / 3 | Sampling period and samples needed to change state |
| `ac_pin` / `led_pin` | 6 / 25 | GPIO numbers |

Voltages are per cell. The defaults are starting points, not measured values for your cells: a Pi 5 recording RAW pulls the voltage down under load, so expect to tune them after a real discharge run.

## Day-to-day commands

| Task | Command |
|---|---|
| Current readings and state | `sudo cinepi-power status` |
| Follow the log | `journalctl -u cinepi-power -f` |
| See hook events | `journalctl -t cinepi-power-hook` |
| Stop the watchdog | `sudo systemctl stop cinepi-power` |

## Checklist once batteries are fitted

None of these could be tested without batteries.

1. **Gauge sanity.** `sudo cinepi-power status` should show a believable percentage and a voltage between about 3.0 and 4.2 V.
2. **Cable detection.** With `journalctl -u cinepi-power -f` running, unplug the cable. `event: ac-lost` should appear within about 15 seconds, and `ac-restored` after plugging back in. If the Pi dies when the cable is pulled, the UPS is not switching over and the rest is moot.
3. **Low warning.** Run on battery until the LED comes on, and note the percentage.
4. **Full discharge run.** With a card you do not mind losing data on, record on battery until the watchdog shuts down. Confirm in the log after reboot that the shutdown was the watchdog's and not a brownout. Raise `crit_volts` if the Pi cut out first.
5. **Restart behaviour.** After a watchdog shutdown, plug the cable in and note whether the Pi boots by itself or needs the power button.
6. **Grace period.** Power on with a critical battery and no cable; confirm the blinking LED and the two-minute delay.

## Installing on a fresh Pi

Files are in this project's `scripts/` folder.

```bash
# From the project folder on your computer
scp scripts/cinepi-power scripts/cinepi-power.conf scripts/cinepi-power.service scripts/10-example-hook pi@cinepi.local:/tmp/

# On the Pi
sudo install -d /etc/cinepi-power/hooks.d
sudo install -m 755 /tmp/cinepi-power /usr/local/bin/cinepi-power
sudo install -m 644 /tmp/cinepi-power.conf /etc/cinepi-power/cinepi-power.conf
sudo install -m 755 /tmp/10-example-hook /etc/cinepi-power/hooks.d/10-log
sudo install -m 644 /tmp/cinepi-power.service /etc/systemd/system/cinepi-power.service
sudo systemctl daemon-reload
sudo systemctl enable --now cinepi-power.service
```

It needs I2C enabled and the `python3-smbus2` package, both already present on the Cinemate image.

To remove it: `sudo systemctl disable --now cinepi-power`, then delete the four installed files and `/etc/cinepi-power`.
