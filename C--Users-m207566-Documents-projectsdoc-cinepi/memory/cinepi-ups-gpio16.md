---
name: cinepi-ups-gpio16
description: "On the cinepi Pi, GPIO16 is the UPS charge-control pin; pulling it high cuts power instantly"
metadata:
  node_type: memory
  type: project
  originSessionId: a3443441-1551-469a-9df8-361e6bbf6137
  modified: 2026-12-03T16:31:12.448Z
---

The cinepi Raspberry Pi 5 has a UPS (fuel gauge MAX1704x at I2C 0x36, GPIO6 = external power present, behaves like a Geekworm X120x; model not confirmed by the user).

On 2026-12-03, enabling a pull-up on GPIO16 with `pinctrl` while no batteries were fitted cut power to the Pi immediately (unclean shutdown, ext4 journal recovery on next boot).

**Why:** GPIO16 appears to be the UPS charge-control line; disabling the charger with no battery drops the output.

**How to apply:** Never probe, pull up, or assign GPIO16 on this Pi, and do not suggest it as a free pin for buttons/encoders/Grove D16. GPIO6 is also reserved (UPS power-present input) and GPIO25 is the low-battery LED used by the `cinepi-power` service.
