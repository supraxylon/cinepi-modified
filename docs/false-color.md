# False color in the web preview

Added to `cinepi` on 2026-12-04. Based on the approach in `supraxylon/cinemate_plus_false_color`: the false color is computed with WebGL in the viewer's browser, so the camera does no extra work whether or not it is recording.

Only the browser preview is covered. False color on the Pi's own HDMI screen is not built yet (see the end).

## Using it

Open `http://cinepi.local:5000` and pick a mode from the **False color** menu in the top bar. The choice is remembered per browser. A link such as `http://cinepi.local:5000/?fc=zones` opens straight into a mode.

| Mode | Link name | Shows |
|---|---|---|
| Exposure zones | `zones` | Grey image with coloured bands: purple 0-2 %, blue 2-10 %, light blue 10-20 %, green 38-42 % (mid grey), pink 52-56 % (skin), yellow 85-95 %, orange 95-99 %, red 99 %+ |
| Clipping only | `clipping` | Normal image; blue where crushed, red where any channel clips |
| Zebras | `zebra` | Normal image; moving stripes at 95 % and above |
| Heat map | `heatmap` | Brightness as blue, cyan, green, yellow, red |
| Focus peaking | `peaking` | Muted image; sharp edges in red |
| Skin tone | `skin` | Grey image; skin-tone hues in magenta |

A legend for the active mode is drawn along the bottom of the picture.

**Levels are measured on the 8-bit preview image, not on the raw sensor data.** Red means the preview is clipped. The raw file usually holds more highlight detail than the preview shows, so treat the bands as a guide until they have been compared against real footage.

## What was changed on the Pi

| Change | File | Backup |
|---|---|---|
| Stream sends `Access-Control-Allow-Origin: *`, so a browser page may read its pixels | `/usr/local/include/nadjieb/mjpeg_streamer.hpp` (one added line), then `cinepi-raw` rebuilt and reinstalled | `mjpeg_streamer.hpp.pre-cors`, `/usr/local/bin/cinepi-raw.pre-cors` |
| Menu, canvas and legend added to the page | `/home/pi/cinemate/src/module/app/templates/template.html` | `template.html.pre-false-color` |
| New WebGL script | `/home/pi/cinemate/src/module/app/static/js/false_color.js` | new file |

Copies are in this project's `scripts/false-color/` folder: `false_color.js`, `template.html`, `template.orig.html` and `template.patch`.

If the stream ever lacks the header (for example after reinstalling `cinepi-raw`), the page falls back to the plain preview and greys out the menu.

## Reapplying after a Cinemate or cinepi-raw update

A Cinemate update replaces `template.html`; a fresh install of the MJPEG library or `cinepi-raw` drops the header.

```bash
# 1. Header: add this line after the Content-Type line of init_res in
#    /usr/local/include/nadjieb/mjpeg_streamer.hpp
#        init_res.setValue("Access-Control-Allow-Origin", "*");

# 2. Rebuild and install cinepi-raw (not while recording)
sudo systemctl stop cinemate-autostart
cd ~/cinepi-raw && ninja -C build
sudo env PKG_CONFIG_PATH=/home/pi/cpp-mjpeg-streamer/build meson install -C build --no-rebuild
sudo ldconfig

# 3. Page: copy the script, then re-add the four template edits listed in template.patch
cp false_color.js ~/cinemate/src/module/app/static/js/
sudo systemctl start cinemate-autostart

# 4. Check
curl -s -m 3 -D - -o /dev/null http://localhost:8000/stream | grep -i access-control
```

If the new Cinemate template differs from `template.orig.html`, apply the four edits by hand rather than copying `template.html` over it.

## Undo

```bash
sudo systemctl stop cinemate-autostart
sudo cp -p /usr/local/bin/cinepi-raw.pre-cors /usr/local/bin/cinepi-raw
sudo cp -p /usr/local/include/nadjieb/mjpeg_streamer.hpp.pre-cors /usr/local/include/nadjieb/mjpeg_streamer.hpp
cd ~/cinemate/src/module/app
cp -p templates/template.html.pre-false-color templates/template.html
rm static/js/false_color.js
sudo systemctl start cinemate-autostart
```

## Not done yet: false color on the Pi's own screen

Three things stand in the way:

- **The HDMI screen's connection is unstable.** Its hot-plug signal flips between connected and disconnected several times a second, even with Cinemate stopped. Cinemate restarts the camera on every reconnect, so the camera restarts about every 5 seconds while that screen is attached.
- **This Cinemate build has no overlay menu.** The HDMI screen shows status readouts only; there is no on-screen menu to add an entry to.
- **Recording load cannot be measured without recording media.** No drive is mounted.

The HDMI picture is passed from the camera straight to the display, so a browser shader cannot reach it. The likely route is a small processing stage inside `cinepi-raw` that recolours the low-resolution preview frame, switched off automatically while recording until measurements show it is safe.
