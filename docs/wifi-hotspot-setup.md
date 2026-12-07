# CinePi Wi-Fi client + hotspot setup

How to reproduce the dual-mode Wi-Fi setup on a Cinemate Pi: the Pi joins a known Wi-Fi network and, at the same time, serves its own hotspot that shares that internet connection.

This is the procedure that was carried out on `cinepi` on 2026-12-02, written as commands you can run again on a fresh install.

## How it works

- The built-in radio runs two interfaces: `wlan0` (client) and a virtual `ap0` (hotspot).
- NetworkManager provides DHCP, DNS and NAT for the hotspot (`ipv4.method shared`). Hotspot clients get `10.42.0.x` addresses and the Pi is `10.42.0.1`.
- The radio can only use one channel, so a small service, `cinepi-net`, keeps the hotspot on the same channel as the upstream network. It also creates `ap0` at boot and connects to any saved network in range.
- The hotspot still runs when no known network is available; clients just have no internet.
- Cinemate's built-in hotspot is switched off, because it takes over `wlan0` and disconnects the client.

## Before you start

- The Pi runs Raspberry Pi OS Bookworm with NetworkManager (the Cinemate image does).
- **Do this over ethernet.** The steps restart Wi-Fi, so an SSH session over Wi-Fi will drop.
- You have the two files from this project's `scripts/` folder: `cinepi-net` and `cinepi-net.service`.
- Credentials are in `configs/secrets.json`: `wifi.SSID` / `wifi.password` for the upstream network and `hotspot.SSID` / `hotspot.password` for the hotspot. The hotspot password must be at least 8 characters.

## Step 1: copy the files to the Pi

From this project folder on your computer:

```bash
scp scripts/cinepi-net scripts/cinepi-net.service pi@cinepi.local:/tmp/
ssh pi@cinepi.local
```

Everything from here on runs on the Pi.

## Step 2: save the upstream Wi-Fi network

Skip this if the network is already saved (`nmcli con show` lists it).

```bash
sudo nmcli con add type wifi ifname wlan0 con-name "Mush" ssid "Mush" \
  wifi-sec.key-mgmt wpa-psk wifi-sec.psk 'UPSTREAM_PASSWORD' \
  connection.autoconnect yes connection.autoconnect-priority 100 \
  802-11-wireless.powersave 2
```

Replace `Mush` and `UPSTREAM_PASSWORD` with `wifi.SSID` and `wifi.password`. Use single quotes around the password so characters like `!` are left alone.

Repeat this step for every network the camera should join by itself. A higher `autoconnect-priority` wins when several are in range.

## Step 3: create the hotspot profile

```bash
sudo nmcli con add type wifi ifname ap0 con-name CinePi-AP-Hotspot autoconnect no \
  ssid "cinemate-ap" \
  802-11-wireless.mode ap 802-11-wireless.band bg 802-11-wireless.channel 11 \
  wifi-sec.key-mgmt wpa-psk wifi-sec.proto rsn \
  wifi-sec.pairwise ccmp wifi-sec.group ccmp wifi-sec.psk 'HOTSPOT_PASSWORD' \
  ipv4.method shared ipv4.addresses 10.42.0.1/24 ipv6.method ignore
```

Replace `cinemate-ap` and `HOTSPOT_PASSWORD` with `hotspot.SSID` and `hotspot.password`.

Two details matter:

- **Keep the profile name `CinePi-AP-Hotspot`.** The service looks for that exact name, and Cinemate reports the hotspot as active only if the name contains "Hotspot".
- **Keep `autoconnect no`.** The service starts the hotspot once it knows the right channel. The channel given here is only a starting value.

## Step 4: turn off Cinemate's own hotspot

```bash
CFG=/home/pi/cinemate/src/settings.json
cp -p $CFG $CFG.pre-cinepi-net
sed -i '/"wifi_hotspot"/,/}/ s/"enabled": true/"enabled": false/' $CFG
python3 -c "import json; json.load(open('$CFG')); print('settings.json is valid')"
sudo systemctl restart wifi-hotspot.service
sudo nmcli con down Hotspot 2>/dev/null
```

The last line stops Cinemate's old hotspot if it is currently running; an error there just means it was not.

## Step 5: install and start the service

```bash
sudo install -m 755 /tmp/cinepi-net /usr/local/bin/cinepi-net
sudo install -m 644 /tmp/cinepi-net.service /etc/systemd/system/cinepi-net.service
sudo systemctl daemon-reload
sudo systemctl enable --now cinepi-net.service
```

## Step 6: verify

Wait about 45 seconds, then:

```bash
sudo cinepi-net status
```

Expected: `wlan0` connected to your network, `ap0` connected to `CinePi-AP-Hotspot`, and both on the same channel.

```bash
# Internet over the Wi-Fi client (expect 204)
curl -s -m 8 --interface wlan0 -o /dev/null -w "%{http_code}\n" \
  http://connectivitycheck.gstatic.com/generate_204

# NAT rule for hotspot clients (expect one masquerade line)
sudo nft list ruleset | grep masquerade

# What the service has been doing
journalctl -u cinepi-net -b --no-pager | tail -20
```

Then reboot (`sudo reboot`) and run `sudo cinepi-net status` again to confirm it comes back by itself. Finally, join the hotspot from a phone and load a web page.

## Day-to-day use

| Task | Command |
|---|---|
| Show status and client count | `sudo cinepi-net status` |
| Follow the service log | `journalctl -u cinepi-net -f` |
| Add another known network | Repeat step 2 with the new SSID and password |
| Forget a network | `sudo nmcli con delete "NAME"` |
| Change the hotspot password | `sudo nmcli con mod CinePi-AP-Hotspot wifi-sec.psk 'NEW_PASSWORD'` then `sudo nmcli con up CinePi-AP-Hotspot` |
| Change the hotspot name | `sudo nmcli con mod CinePi-AP-Hotspot ssid "NEW_NAME"` then `sudo nmcli con up CinePi-AP-Hotspot` |
| Stop sharing temporarily | `sudo systemctl stop cinepi-net && sudo nmcli con down CinePi-AP-Hotspot` |

When connected to the hotspot, the camera is at `10.42.0.1`: the Cinemate interface is `http://10.42.0.1:5000` and the clean stream is `http://10.42.0.1:8000/stream`.

## Behaviour to expect

- **Dual-band networks get pinned to 2.4 GHz.** If a network broadcasts the same name on 2.4 and 5 GHz, the service sets that saved network to 2.4 GHz only. Without this the Pi hops between bands and the hotspot keeps restarting. You will see `pinning '<name>' to 2.4 GHz` in the log the first time.
- **The hotspot blips when the upstream channel changes.** Moving to a network on a different channel restarts the hotspot on the new channel; clients reconnect after a few seconds.
- **5 GHz-only upstream networks are best effort.** The hotspot follows onto the 5 GHz channel, which fails on channels the regulatory domain does not allow for access points.
- **With ethernet plugged in, traffic prefers the cable.** Hotspot clients still get internet; it just goes out over ethernet.
- **Wi-Fi country code.** `/boot/firmware/cmdline.txt` on this Pi sets `cfg80211.ieee80211_regdom=SE`. If the camera is used elsewhere, change it to the right country code so the allowed channels are correct.

## Troubleshooting

| Symptom | Check |
|---|---|
| Hotspot not visible | `journalctl -u cinepi-net -b | tail -30`; `iw dev` should list `ap0` |
| Hotspot visible, no internet | `sudo cinepi-net status` (is `wlan0` connected?), then the `curl` test from step 6 |
| Client never connects to the upstream network | `nmcli dev wifi list ifname wlan0` (is it in range?), then `sudo nmcli con up "NAME"` to see the error |
| `ap0` stuck in "connecting" | The two interfaces are on different channels; `sudo systemctl restart cinepi-net` |
| Old `CinePi` hotspot is back and the client dropped | `settings.json` has `wifi_hotspot.enabled` set back to `true`; redo step 4 |

## Undo

```bash
sudo systemctl disable --now cinepi-net.service
sudo nmcli con delete CinePi-AP-Hotspot
sudo iw dev ap0 del
sudo rm /usr/local/bin/cinepi-net /etc/systemd/system/cinepi-net.service
sudo systemctl daemon-reload
cp -p /home/pi/cinemate/src/settings.json.pre-cinepi-net /home/pi/cinemate/src/settings.json
sudo systemctl restart wifi-hotspot.service
```

Restoring the backup brings back Cinemate's original `CinePi` hotspot. It also discards any other `settings.json` edits made since the backup; to keep those, set `"enabled": true` under `wifi_hotspot` by hand instead of copying the backup. To let a saved network use 5 GHz again: `sudo nmcli con mod "NAME" 802-11-wireless.band ""`.
