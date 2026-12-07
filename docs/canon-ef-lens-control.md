# Canon EF / EF-S lens control on the CinePi

What it takes to power a Canon EF or EF-S lens from this camera and control its autofocus and aperture, and what is known about image stabilization.

Researched 2026-12-03. Product details and prices come from the vendor's pages and third-party articles on that date; anything the sources did not state is marked as unknown. Nothing in this document has been installed or tested on the Pi.

## Summary

- **A ready-made solution exists.** The Pinefeat CEF168 is a lens control board plus mount adapter that powers a Canon EF/EF-S lens and exposes focus and aperture to the Raspberry Pi camera stack. Its lens protocol was reverse engineered.
- **Buy the Raspberry Pi HQ Camera version, not the OneInchEye one.** The page you linked is for Will Whang's OneInchEye sensor board. This build uses the HQ camera (IMX477), which has its own variant.
- **Autofocus and aperture are supported. Image stabilization is not documented anywhere.** No source I read says whether the board activates IS. Ask the vendor before buying if IS matters.
- **Cinemate has no lens controls today.** The board will work with the standard Raspberry Pi camera tools straight away. Getting focus and aperture into Cinemate's own interface and buttons is development work.
- **Your lens will be very telephoto on this sensor.** The IMX477 is far smaller than the APS-C sensor an EF-S lens is designed for.

## What to buy

| Item | Price | Notes |
|---|---|---|
| [EF / EF-S Lens Controller & Adapter for Raspberry Pi HQ Camera](https://www.pinefeat.co.uk/store/p/canon-ef-s-lens-controller-adapter-for-raspberry-pi-high-quality-camera) | £92.00 | The right variant for this build. Also sold on [Tindie](https://www.tindie.com/products/pinefeat/ef-lens-controller-for-raspberry-pi-hq-camera/) at $127. |
| [Serial cable for CEF168](https://www.pinefeat.co.uk/store/p/cef168-serial-cable-15) | £2.00 | Optional. Needed only for the serial control route described below. |

For comparison, the [OneInchEye version you linked](https://www.pinefeat.co.uk/store/p/canon-ef-s-lens-controller-adapter-for-oneincheye-camera) starts at £86 and is designed to bolt onto a different sensor board.

Package contents for the HQ version, according to a [CNX Software article](https://www.cnx-software.com/2025/06/18/raspberry-pi-hq-camera-gets-adapter-for-canon-ef-ef-s-lenses-used-with-dslr-cameras/) (the store page itself does not list them):

- Canon EF/EF-S to C-mount adapter (66 x 26.5 mm)
- Lens control board (38 x 38 mm)
- Flex camera cable
- 8-wire lens cable
- 2-wire power cable
- Standoffs, screws and nuts

### Check with the vendor before ordering

1. **C or CS mount.** The listing says "C Mount" and also "Raspberry Pi High Quality Camera (CS Mount variant)". The HQ camera is natively CS mount and becomes C mount with its adapter ring fitted. Confirm which configuration the adapter expects.
2. **Image stabilization.** Ask whether the board activates IS on lenses that have it.
3. **Your exact lens model.** The vendor says the board was tested with a variety of Canon lenses but publishes no list, and states that compatibility cannot be guaranteed for every lens.

## What the board can and cannot do

| Function | Supported | How |
|---|---|---|
| Power the lens | Yes | 3.3 V from the camera connector plus 5 V from the Pi's GPIO header |
| Autofocus | Yes | Contrast-detect autofocus through libcamera, after a one-time calibration |
| Manual focus by command | Yes | `focus_absolute` control, or serial commands |
| Aperture | Yes, write-only | `iris_absolute` / `iris_relative` controls, or serial commands. Canon lenses do not report their current aperture. |
| Read focal length, focus distance, lens ID | Serial only | Not exposed through the camera stack |
| Image stabilization | Unknown | Not mentioned in the store page, README, serial protocol or press coverage |
| Zoom | No | Zoom on these lenses is mechanical |

### About image stabilization

The only IS-related fact I found is in the community protocol notes: a lens command `93 XX YY ZZ` labelled "Set IS parameters", with no explanation of the parameters. None of the open projects below document turning IS on or off. Treat IS as unsupported until the vendor says otherwise.

### Lens motor types

The vendor's guidance on which lenses work best:

- **STM:** quietest and the best choice.
- **USM:** also good.
- **DC (micro motor):** slower, and may need a tuning change (`step_frames` raised to 6) to stop the autofocus overshooting.

## Practical caveats for this build

- **Field of view.** The IMX477 has a diagonal of about 7.9 mm against about 27 mm for Canon APS-C. An EF-S lens frames roughly 3.4 times tighter here than on a Canon crop body, about 5.5 times tighter than full frame. An 18-55 mm kit lens behaves like a 100-300 mm full-frame lens.
- **Power.** The lens motors draw from the Pi's 5 V rail, and this Pi already reports undervoltage. Fix the power supply before adding a lens.
- **Weight.** Support the lens or the adapter, not the sensor board. The HQ listing mentions a built-in tripod mount on the adapter.
- **Autofocus is contrast-detect.** It hunts back and forth to find focus, which shows in footage. For cinema use, a "focus once on a button press" mode is more useful than continuous autofocus.
- **Kernel or firmware upgrades undo the install.** They overwrite the modified camera overlay, so the driver install has to be repeated afterwards.

## How it connects

Based on the vendor's README and troubleshooting notes. The assembly guide PDF could not be read during research, so follow it for the definitive steps: <https://docs.pinefeat.co.uk/cef168-assembly-rpi-hq-camera.pdf>

1. The control board sits between the camera and the Pi on the camera ribbon. A short flex cable runs from the HQ camera to the connector labelled **CAMERA** on the board, and a longer one from the board to the Pi's CAM/DISP 0 port.
2. The 8-wire lens cable links the board to the electrical contacts in the EF mount adapter.
3. The 2-wire power cable brings 5 V from the Pi's GPIO header. On the Pi header, 5 V is on physical pins 2 and 4 and ground on pin 6; confirm the intended pins in the assembly guide.
4. Set the lens's AF/MF switch to AF.

Wrong flex cable orientation can short the board. The vendor's warning sign is LED activity on first power-up; if you see it, power off and re-check the cables.

The board is controlled over the camera's own I2C bus, not the GPIO header's bus 1, so it does not clash with the Grove HAT, quad encoder or CFExpress hat addresses listed in the wiring guide.

**Self-test without any software:** flip the AF/MF switch three times within 15 seconds. The lens should run focus from minimum to infinity and then close and reopen the aperture.

## Software setup on this Pi

The vendor's driver is at <https://github.com/pinefeat/cef168> (GPL-2.0). It requires 64-bit Raspberry Pi OS Bookworm, which this Pi runs.

What I checked on the Pi:

- Kernel headers matching the running kernel (6.12.25) are installed, as are `make`, `gcc`, `dtc`, `v4l2-ctl` and `media-ctl`.
- `/boot/firmware/config.txt` already contains `dtoverlay=imx477,cam0`, which is the line the vendor specifies for a Pi 5 on the CAM0 port.
- The stock IMX477 tuning file has no autofocus section, so one has to be added.

### Step 1: build and install the driver

```bash
cd ~
git clone https://github.com/pinefeat/cef168.git
cd cef168
./configure.sh          # choose imx477; expect "All overlays files were updated successfully"
make
sudo make install       # replaces /boot/firmware/overlays/imx477.dtbo, keeping a backup
sudo reboot
```

### Step 2: confirm the lens is seen

Stop Cinemate first so the camera is free:

```bash
sudo systemctl stop cinemate-autostart

export DEV_MEDIA=$(v4l2-ctl --list-devices | awk '/unicam|rp1-cfe/ {found=1} found && /\/dev\/media/ {print; exit;}')
export DEV_LENS=$(media-ctl -d $DEV_MEDIA -p | awk '/entity.*cef168.*-000d/ {found=1} found && /\/dev\/v4l-subdev/ {print $4; exit;}')
echo $DEV_LENS
v4l2-ctl -d $DEV_LENS --all
```

`DEV_LENS` should print a `/dev/v4l-subdev` path. If it is empty, see the vendor's [troubleshooting notes](https://github.com/pinefeat/cef168/blob/main/doc/troubleshooting.md).

### Step 3: calibrate

```bash
./calibrate -d $DEV_LENS
```

The lens sweeps from minimum focus to infinity and the tool prints the values for an `rpi.af` tuning section. A calibrated lens then reports a positive `focus_absolute` maximum (the vendor's example is 1203); 0 or 32767 means it is not calibrated. A zoom lens may need recalibrating after you change focal length.

### Step 4: make an autofocus tuning file

1. Copy `/usr/share/libcamera/ipa/rpi/pisp/imx477.json` to a new file, for example `/home/pi/cinemate/resources/tuning_files/imx477-ef.json`.
2. Add an `rpi.af` section between the `rpi.sharpen` and `rpi.hdr` blocks, using the README's example with the values from your calibration. Keep only the `normal` range and leave the PDAF settings at zero.

### Step 5: test outside Cinemate

```bash
rpicam-hello --tuning-file /home/pi/cinemate/resources/tuning_files/imx477-ef.json --timeout 0

# Aperture (value from the vendor's example)
v4l2-ctl -d $DEV_LENS -c iris_absolute=2260
```

Add `LIBCAMERA_LOG_LEVELS=RPiAf:DEBUG` in front of `rpicam-hello` to watch the autofocus work. Restart Cinemate afterwards with `sudo systemctl start cinemate-autostart`.

## Getting it into Cinemate

This is the part with no off-the-shelf answer.

What already exists on this Pi:

- **Tuning file hook.** `settings.json` has a `tuning_file_override` per camera (currently disabled). Pointing it at the autofocus tuning file from step 4 makes Cinemate load it.
- **Recorder options.** Cinemate's recorder, `cinepi-raw`, is built on the standard Raspberry Pi camera app code, which includes the autofocus and lens-position options.

What is missing:

- **No lens controls in Cinemate.** Nothing in Cinemate's code refers to autofocus, lens position or aperture, so there are no buttons, dial actions or web controls for them.
- **Custom libcamera.** Cinemate runs its own libcamera fork. Whether the autofocus algorithm behaves the same there as in the stock build is untested.

Three ways forward, easiest first:

1. **Aperture and focus from the shell.** The lens is a separate device from the sensor, so `v4l2-ctl` commands against `$DEV_LENS` should work while Cinemate is recording. Usable immediately over SSH; no integration.
2. **Serial control mapped to hardware.** The board has a 3.3 V serial port (115200 baud) with plain text commands, and GPIO 14/15 are free on this Pi. A small script could turn a rotary encoder into a focus puller and another into an aperture ring. Useful commands:

   | Command | Action |
   |---|---|
   | `h` | Print lens info (ID, focal length, aperture range, focus distance) |
   | `f500` | Set absolute focus position |
   | `f+50` / `f-50` | Nudge focus toward infinity / closer |
   | `a5.6` | Set aperture to f/5.6 |
   | `a+1.0` / `a-1.0` | Open / close by one stop |
   | `s1` to `s4` | Focus speed, if the lens supports it |
   | `l`, `d` | Read focal length, focus distance range |

   The vendor says the serial route does not need the kernel driver. Whether serial and the driver can be used together is not stated.
3. **Proper integration.** Add focus and aperture commands to Cinemate and a push-to-focus trigger to `cinepi-raw`, then bind them in `settings.json` like any other control. This is the version worth contributing upstream, and the largest piece of work.

## Related projects

| Project | What it is |
|---|---|
| [pinefeat/cef168](https://github.com/pinefeat/cef168) | Driver, calibration tool and docs for the CEF168 board. The practical route. |
| [Kernel driver patch for cef168](https://lkml.indiana.edu/2606.0/01986.html) | The vendor's driver under review for the mainline Linux kernel. |
| [INDI driver for CEF168](https://drivers.indilib.org/focusers/pinefeat/cef/cef/) | Astronomy software support, using the serial port. |
| [marcan: Canon EF protocol notes](https://gist.github.com/marcan/858c242db2fc595da1e0bb70a05192fc) | The most complete public write-up of the lens protocol: an SPI-like bus at 5 V logic, with a command table (focus `44`, aperture `12`/`13`, lens info `80`, IS parameters `93`). |
| [Bando: "How to Move Canon EF Lenses"](https://web.media.mit.edu/~bandy/invariant/move_lens.pdf) | MIT Media Lab note describing the signals. Not read during this research; cited by the other projects. |
| [Jana-Marie/EF-S-Adapter](https://github.com/Jana-Marie/EF-S-Adapter) | Open hardware and firmware (STM32, MIT licence) for driving EF/EF-S lenses. Experimental; its README warns it can damage a lens. |
| [ASCOM EF Lens Controller](https://www.scribd.com/document/457130806/ascom-efEN-pdf) | Arduino-based focus and aperture controller for astronomy. |
| [stm32samples: Canon managing device](https://git.sao.ru/eddy/stm32samples/raw/branch/master/F1:F103/Canon_managing_device/Readme.md) | STM32 controller checked with EF 85, 200 and 400 mm lenses. |
| [Hackaday: USB adaptor for Canon lenses](https://hackaday.com/2020/10/24/proprietary-lenses-are-no-problem-with-this-usb-adaptor/) | Write-up of a ring-shaped USB controller board for EF lenses. |
| [will127534/OneInchEye](https://github.com/will127534/OneInchEye) and [StarlightEye](https://github.com/will127534/StarlightEye) | Will Whang's larger sensor boards, which the product you linked is made for. Relevant if you upgrade the sensor later. |

The do-it-yourself projects are useful for understanding the protocol and for the image stabilization question, but each needs custom electronics: the lens bus runs at 5 V logic and the Pi's GPIO is 3.3 V.

## Open questions

- Does the CEF168 activate image stabilization? (Ask the vendor.)
- Which exact EF-S lens is this, and does it have an STM, USM or DC motor?
- C or CS mount configuration for the HQ adapter.
- Does autofocus behave correctly under Cinemate's libcamera fork?
- Can the board's serial port and kernel driver be used at the same time?
