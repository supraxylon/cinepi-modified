# CinePi SD card backups

| File | Taken | Raw size | SHA-256 of the `.zst` file |
|---|---|---|---|
| `cinepi-sd-2026-12-04.img.zst` | 2026-12-04, before the false color work | 6.25 GB (1.24 GB compressed) | `4751c95d41e42b8d02109d9d84e98389c3379b3ce4bb2dfeeaea444b9ee1669d` |
| `cinepi-sd-2026-12-04-pre-cfe.img.zst` | 2026-12-04 evening, before fitting the CFE hat and switches | 16 GB (1.33 GB compressed) | `c68fe994c0e40ea81b3ff8946d5400a1a63ac36624b99731361374d4d45a4d22` |

Each image covers the partition table, the boot partition and the root partition (5.3 GB in the first image, 15.5 GB in the second, after it was expanded). They were taken with the root filesystem frozen, so they are consistent. The rest of the 58 GB card is unallocated and is not in the images.

The second image includes everything in the first plus: false color in the web preview, the expanded root partition, the HDMI always-connected setting, and the PCIe lines for the CFE hat. Restoring it needs a card of 16 GB or larger.

Both images contain the Wi-Fi and hotspot passwords. Treat them like `configs/secrets.json`.

## Restore

Raspberry Pi Imager reads `.zst` files directly: choose "Use custom" as the operating system, pick the file, and write it to a card of 8 GB or larger (16 GB or larger for the `pre-cfe` image).

From Linux or WSL:

```bash
zstd -dc cinepi-sd-2026-12-04.img.zst | sudo dd of=/dev/sdX bs=4M conv=fsync status=progress
```

Replace `/dev/sdX` with the card. Check it with `lsblk` first: `dd` overwrites whatever it is pointed at.

## Verify the file

```bash
sha256sum cinepi-sd-2026-12-04.img.zst
```
