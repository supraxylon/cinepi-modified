# CinePi wiring guide

How to wire controls and peripherals to this specific build: a Raspberry Pi 5 Model B running Cinemate with an IMX477 sensor.

The pin assignments below were read from the Pi on 2026-12-03 (`/home/pi/cinemate/src/settings.json` and the live GPIO state). If you edit `settings.json`, this document goes stale; the file is the source of truth.

## Ground rules

- **Pin numbers are GPIO (BCM) numbers**, not physical header positions. Each table also gives the physical pin in brackets. A pinout reference is at <https://pinout.xyz>.
- **GPIO is 3.3 V only.** Never connect 5 V to a GPIO pin. Power encoder modules from 3.3 V, not 5 V.
- **Power the Pi down before wiring.** Use the web interface or `sudo shutdown -h now`, then remove power.
- **Settings changes need a Cinemate restart:** `sudo systemctl restart cinemate-autostart`.
- **Edit settings with** `nano /home/pi/cinemate/src/settings.json`. Keep it valid JSON; Cinemate will not start otherwise.

## What is connected today

| Item | Connection | State |
|---|---|---|
| IMX477 sensor | CAM/DISP 0 ribbon connector | Working |
| HDMI monitor | HDMI 0 (the port nearest USB-C), forced to 1920x1080@60 | Working |
| USB touchscreen (QDtech MPI5001) | USB | Detected |
| Ethernet | RJ45 | Working |
| I2C bus 1 (GPIO 2/3) | header pins 3 and 5 | Enabled, nothing attached |

The HyperPixel 4 Square display overlay in `/boot/firmware/config.txt` is commented out. It claimed GPIO 10 and 18 and stopped Cinemate from starting. A HyperPixel takes over almost the entire GPIO header, so it cannot be combined with the controls in this guide.

## Current pin map

These are the pins Cinemate claims at startup.

| Function | GPIO (pin) | Direction | How to wire |
|---|---|---|---|
| Record button A | 7 (26) | input, pull-up | Momentary switch between the pin and GND (pin 25) |
| Record button B | 10 (19) | input, pull-up | Momentary switch between the pin and GND (pin 20) |
| System button | 13 (33) | input, pull-down | Momentary switch between the pin and 3.3 V (pin 17) |
| Zoom switch | 24 (18) | input, pull-up | Latching switch between the pin and GND (pin 20) |
| Shutter sync switch | 22 (15) | input, pull-up | Latching switch between the pin and GND (pin 14) |
| Rec light (tally) | 21 (40) | output | LED plus 220-330 ohm resistor between the pin and GND (pin 39) |
| Record beeps | 18 (12) | output | Three quick rising tones when recording starts, then silent. Driven by the `cinepi-beep` service, not Cinemate. |
| I2C SDA / SCL | 2 (3) / 3 (5) | bus | Shared by all I2C devices |
| UPS power-present signal | 6 (31) | input | Driven by the UPS: high while cable power is present |
| UPS charge control | 16 (36) | reserved | **Never connect anything here.** See the warning below. |
| Low-battery LED | 25 (22) | output | LED plus 220-330 ohm resistor between the pin and GND (pin 20) |

System button gestures: single click changes resolution, double click restarts Cinemate, triple click reboots, a 3-second hold mounts or unmounts the drive.

**Free pins** for new controls: 4, 5, 8, 9, 11, 12, 17, 19, 20, 23, 26, 27. Leave GPIO 0 and 1 alone (reserved for HAT identification).

> **GPIO 16 belongs to the UPS.** Pulling it high cut power to the Pi instantly during testing (with no batteries fitted). Do not wire a button, encoder or Grove module to it. Details are in `ups-power.md`.

## Record button

You only need one. No resistor is required, because the Pi's internal pull-up is used.

1. Wire one leg of a momentary push button to GPIO 7 (physical pin 26).
2. Wire the other leg to GND (physical pin 25, right next to it).
3. Press to start recording, press again to stop.

The matching entry already exists in `settings.json`:

```json
{ "pin": 7, "pull_up": true, "debounce_time": 0.1, "press_action": { "method": "rec" } }
```

To add a rec light, wire an LED's long leg through a 220-330 ohm resistor to GPIO 21 (pin 40) and its short leg to GND (pin 39). Cinemate turns it on while frames are actually being written and off when recording stops.

## Record beeps

Cinemate's own record tone is one continuous tone for the whole take. It is switched off here (`rec_tone_pin` and `pwm_pin` are both `[]` in `settings.json`) and replaced by a small service, `cinepi-beep`, that plays a short sequence when recording starts and then goes silent. The rec light above shows that recording is still running.

**Wiring.** Use a passive piezo buzzer (one that needs a tone signal, not one that beeps by itself when powered):

1. Buzzer `+` to GPIO 18 (physical pin 12).
2. Buzzer `-` to GND (physical pin 14).

A bare piezo disc can be driven straight from the pin. A magnetic buzzer or small speaker draws too much current for a GPIO pin and needs a transistor or a buzzer module. On the Grove HAT, a Grove Buzzer module plugs into D18.

**Settings.** Edit `/etc/cinepi-beep/cinepi-beep.conf`, then run `sudo systemctl restart cinepi-beep`. A pattern is a list of `frequency:milliseconds` steps, where frequency 0 is a pause:

```ini
start_pattern = 1200:70 0:50 1600:70 0:50 2000:120
stop_pattern =
```

`stop_pattern` is empty, so stopping is silent. A falling pair such as `1600:70 0:50 1000:120` gives an audible stop confirmation.

**Test without recording:**

```bash
sudo cinepi-beep test         # start pattern
sudo cinepi-beep test stop    # stop pattern
```

**Install on a fresh Pi** (files are in `scripts/`):

```bash
sudo install -d /etc/cinepi-beep
sudo install -m 755 cinepi-beep /usr/local/bin/cinepi-beep
sudo install -m 644 cinepi-beep.conf /etc/cinepi-beep/cinepi-beep.conf
sudo install -m 644 cinepi-beep.service /etc/systemd/system/cinepi-beep.service
sudo systemctl daemon-reload
sudo systemctl enable --now cinepi-beep.service
```

Then set `"rec_tone_pin": []` and add `"pwm_pin": []` under `gpio_output` in `/home/pi/cinemate/src/settings.json` and restart Cinemate. Without the `pwm_pin` line Cinemate falls back to a continuous tone on GPIO 19.

## Rotary encoder (wired straight to the header)

This covers a standard incremental encoder such as a KY-040 module or a bare EC11. Each encoder needs two GPIO pins, plus a third if you use its push button. No encoder is configured today (`"rotary_encoders": []`).

### Wiring one encoder

| Encoder pin | Connect to |
|---|---|
| CLK (A) | GPIO 17 (pin 11) |
| DT (B) | GPIO 27 (pin 13) |
| SW (push button) | GPIO 23 (pin 16) |
| + (KY-040 only) | 3.3 V (pin 17) |
| GND (and the bare encoder's common pin) | GND (pin 9 or 14) |

A KY-040 has pull-up resistors tied to its `+` pin, so that pin must go to 3.3 V. A bare EC11 has no `+`; connect its common pin and one switch leg to GND.

### Settings

Replace the empty `rotary_encoders` list:

```json
"rotary_encoders": [
  {
    "enabled": true,
    "clk_pin": 17,
    "dt_pin": 27,
    "button_pin": 23,
    "encoder_actions": {
      "rotate_clockwise":        { "method": "inc_iso" },
      "rotate_counterclockwise": { "method": "dec_iso" }
    },
    "button_actions": {
      "press_action": { "method": "set_iso_lock" }
    }
  }
]
```

If the dial runs backwards, swap the `clk_pin` and `dt_pin` numbers.

### What a dial can control

| Setting | Clockwise | Counter-clockwise |
|---|---|---|
| ISO | `inc_iso` | `dec_iso` |
| Shutter angle | `inc_shutter_a` | `dec_shutter_a` |
| Frame rate | `inc_fps` | `dec_fps` |
| White balance | `inc_wb` | `dec_wb` |
| Digital zoom | `inc_zoom` | `dec_zoom` |

Each step moves through the lists under `arrays` in `settings.json` (for example `iso_steps`). The push button accepts the same gestures as any other button: `press_action`, `single_click_action`, `double_click_action`, `triple_click_action`, `hold_action`.

### A second, third or fourth encoder

Add more objects to the list using free pins. A suggested layout that stays clear of everything else:

| Encoder | CLK | DT | SW |
|---|---|---|---|
| 1 (ISO) | 17 | 27 | 23 |
| 2 (shutter) | 19 | 26 | 20 |
| 3 (fps) | 8 | 9 | 11 |
| 4 (WB) | 4 | 5 | 12 |

Four encoders with push buttons use every remaining free pin.

### Alternative: Adafruit I2C quad encoder

Cinemate also supports the Adafruit quad rotary encoder board (product 5752): four dials with push buttons on four wires (3.3 V, GND, SDA on GPIO 2, SCL on GPIO 3, I2C address `0x49`). It is already enabled in `settings.json` with ISO, shutter, fps and white balance mapped, so it works as soon as it is plugged in.

Until one is attached, Cinemate logs a "No I2C device at address: 0x49" warning every five seconds. To silence it, set `"enabled": false` under `quad_rotary_controller`.

## Using the Grove Base HAT

The Seeed Grove Base HAT stacks on the 40-pin header and breaks the GPIO out into 4-wire Grove sockets. It also adds what the Pi lacks: analog inputs, so potentiometers can be used as dials.

Port details below are from Seeed's published layout for the full-size "Grove Base Hat for Raspberry Pi". Check them against the silkscreen on your board before wiring, since the Pi Zero version has fewer ports.

### How a Grove socket maps to GPIO

Every socket has four wires: signal 1 (yellow), signal 2 (white), VCC (red, 3.3 V) and GND (black). A digital socket labelled `Dn` carries GPIO `n` on yellow and GPIO `n+1` on white.

| Socket | Yellow | White | Use in this build |
|---|---|---|---|
| D5 | GPIO 5 | GPIO 6 | Yellow is free (button). White is the UPS power signal, so no encoder here. |
| D16 | GPIO 16 | GPIO 17 | **Do not use.** GPIO 16 is the UPS charge control. |
| D18 | GPIO 18 | GPIO 19 | Record beeps are on 18 (Grove Buzzer goes here) |
| D22 | GPIO 22 | GPIO 23 | Shutter sync switch is on 22 |
| D24 | GPIO 24 | GPIO 25 | Zoom switch is on 24; low-battery LED is on 25 |
| D26 | GPIO 26 | GPIO 27 | Free: the only socket with both wires free, so the encoder goes here |
| PWM | GPIO 12 | GPIO 13 | System button is on 13 (white wire) |
| UART | GPIO 14 | GPIO 15 | Free |
| I2C (x3) | SCL | SDA | Quad encoder, OLED, UPS gauge |
| A0, A2, A4, A6 | analog channel 0 / 2 / 4 / 6 | next channel up | Potentiometers |

Three of Cinemate's default pins have no Grove socket: GPIO 7 and 10 (record buttons) and GPIO 21 (rec light). Either reach them through the HAT's pass-through header pins, or move them to a socket as shown below.

### Recommended Grove layout

| Socket | Device | Settings change |
|---|---|---|
| D5 | Record button | Change a record button's `pin` from 7 to 5 |
| UART | Rec light (Grove LED) | Change `rec_out_pin` from `[21]` to `[14]` |
| D26 | Rotary encoder (ISO) | `clk_pin` 26, `dt_pin` 27 |
| D24 | Zoom switch | None |
| D22 | Shutter sync switch | None |
| A0 | ISO potentiometer | `"iso_pot": 0` |
| A2 | Shutter angle potentiometer | `"shutter_a_pot": 2` |
| A4 | Frame rate potentiometer | `"fps_pot": 4` |
| I2C | Adafruit quad encoder (Grove to STEMMA QT cable) | None |

Pick dials or potentiometers for a given setting, not both, or they will fight over the value.

### Grove buttons

A Grove button module is active-high: it outputs 3.3 V when pressed and has its own pull-down resistor. Set `"pull_up": false` for it:

```json
{ "pin": 5, "pull_up": false, "debounce_time": 0.1, "press_action": { "method": "rec" } }
```

A plain switch wired to a Grove cable (yellow to one leg, black to the other) behaves like the header wiring earlier and keeps `"pull_up": true`.

### Grove rotary encoder

A Grove encoder module uses both signal wires of one digital socket, so on D26 it is `clk_pin` 26 and `dt_pin` 27. Use the same `rotary_encoders` block as the direct-wired example with those two numbers, and leave out `button_pin` if the module has no push button output.

A KY-040 can also plug into a Grove socket with a Grove-to-jumper cable: CLK to yellow, DT to white, `+` to red, GND to black. Its SW pin then needs a separate GPIO.

### Potentiometers on the analog ports

1. Plug Grove rotary angle sensors (or any 10 k linear pot: outer legs to red and black, wiper to yellow) into A0, A2 and A4.
2. Map the channels in `settings.json`:

```json
"analog_controls": {
  "iso_pot": 0,
  "shutter_a_pot": 2,
  "fps_pot": 4,
  "wb_pot": "None"
}
```

3. Leave every unused channel as `"None"`. An unconnected analog input floats and causes false readings.

Cinemate detects the HAT automatically at startup. This install looks for the HAT's converter at I2C address `0x08`. After fitting the HAT, confirm it is there:

```bash
sudo i2cdetect -y 1
```

You should see `08`. If you see `04` instead (older HAT revisions), Cinemate will not find it without a code change in `src/module/analog_controls.py`.

### Things to check before committing to the Grove HAT

- **Stacking with the CFExpress hat.** Both need access to the Pi. Confirm the two boards physically fit together, or plan on a header extender.
- **I2C addresses in use.** UPS fuel gauge `0x36`, Grove HAT `0x08`, quad encoder `0x49`, CFExpress hat `0x34`. No clashes.
- **The D16 socket.** With this UPS fitted, anything plugged into D16 can pull GPIO 16 high and cut power. Consider covering that socket.

## CFExpress hat (for later)

PCIe is not enabled for this board yet. In `/boot/firmware/config.txt`, these two lines currently sit under a `[cm5]` section, which a Pi 5 Model B ignores:

```
dtparam=pciex1
dtparam=pciex1_gen=3
```

Copy them under the `[all]` section and reboot. Cinemate then detects the hat by itself (it looks for the hat's controller at I2C address `0x34`) and mounts the card at `/media/RAW`.

## Checking your wiring

Run these on the Pi over SSH.

```bash
# Which pins are claimed, and by what ("lg" means Cinemate)
sudo gpioinfo | grep '\[used' | grep GPIO

# Which I2C devices are attached
sudo i2cdetect -y 1

# Watch Cinemate react while you press buttons or turn dials
journalctl -u cinemate-autostart -f

# If Cinemate fails to start, the reason is near the end of this
journalctl -u cinemate-autostart -b --no-pager | tail -40
```

A `GPIO busy` error at startup means something else (usually a `dtoverlay` line in `config.txt`) has claimed a pin that `settings.json` asks for.
