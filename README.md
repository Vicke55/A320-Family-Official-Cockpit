# GeoFS A320 Cockpit – Official 10.22

A custom Airbus A320 cockpit modification for GeoFS, featuring a 3D cockpit model, interactive instrument displays and an onboard EFB (Electronic Flight Bag).

## Features

- Custom 3D A320 cockpit.
- Two PFD displays.
- Three additional instrument displays:
  - NAV 1 – left
  - ENG – centre
  - NAV 2 – right
- Live instrument data using GeoFS native renderers.
- Interactive EFB for cockpit configuration.
- Individual position, rotation and size settings for NAV 1, ENG and NAV 2.
- Live updates when changing display settings.
- EFB position, rotation and size configuration.
- Cockpit lighting and sound controls.
- Settings are saved automatically.

## Installation

1. Install the Tampermonkey browser extension.
2. Open the userscript file `GeoFS_A320_Cockpit_10.17.user.js`.
3. Install or copy the script into Tampermonkey.
4. Open GeoFS and load the supported A320 aircraft.
5. The custom cockpit will load automatically.

**Important:** The script is designed for the GeoFS beta website:
[https://beta.geo-fs.com/geofs.php?a=22](https://beta.geo-fs.com/geofs.php?a=22)

## Configuration

All cockpit settings are controlled through the EFB inside the cockpit.

The three additional displays have independent settings:

- Position X, Y and Z
- Rotation X, Y and Z
- Display size

Changes update live.

Position values use cockpit model coordinates. Rotation values are in degrees.

## Version

**Official version: 10.22**

The cockpit configuration is controlled through the EFB. The separate COCKPIT menu button has been removed.

## Credits and License

Cockpit model **"A320 Cockpit 2"** by [**davidmarton1987**](https://sketchfab.com/davidmarton1987) ([Sketchfab model](https://sketchfab.com/3d-models/a320-cockpit-2-5fb0c671a91042c1a9d8f2cf3e2df021)), licensed under [**CC BY 4.0**](https://creativecommons.org/licenses/by/4.0/).

Changes: animations, instrument screens, levers, lights and sound added for GeoFS.

The original 3D model is credited to its creator. The modifications made for this GeoFS project are separate from the original model.

## Disclaimer

This is a community-made modification and is not an official Airbus or GeoFS product.

Use at your own discretion. Compatibility may change when GeoFS is updated.

## Credits

- **3D model:** davidmarton1987
- **Simulator:** GeoFS
- **Cockpit integration and development:** Vicke55

