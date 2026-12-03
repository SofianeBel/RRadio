<div align="center">

<img src="docs/assets/logo.png" alt="TuneWheel Logo" width="180" />

# TuneWheel

**A transparent gaming radio overlay and On-Demand audio player for Windows.**

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-0078D6.svg?logo=windows)](https://www.microsoft.com/windows)
[![Tauri](https://img.shields.io/badge/Tauri-v2-FFC131.svg?logo=tauri)](https://tauri.app)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react)](https://react.dev)
[![Rust](https://img.shields.io/badge/Rust-2021-DEA584.svg?logo=rust)](https://www.rust-lang.org)
[![Status](https://img.shields.io/badge/Status-Active%20Open%20Source-brightgreen.svg)](#)

[Download Installer](#install-and-run) • [Keybindings](#global-hotkeys) • [Contributing](CONTRIBUTING.md) • [Legal Disclaimer](DISCLAIMER.md)

</div>

---

> [!WARNING]
> ### Important Legal Notice and Non-Affiliation Disclaimer
> **TuneWheel is an independent, non-commercial fan project created solely for educational, research, and cultural preservation purposes.**
>
> - TuneWheel is **not** affiliated with, authorized, maintained, sponsored, or endorsed by **Rockstar Games, Inc.**, **Take-Two Interactive Software, Inc.**, **Google LLC**, or any of their affiliates.
> - "Grand Theft Auto", "GTA", "Vice City", and all station names and logos are registered trademarks of Take-Two Interactive Software, Inc.
> - **No copyrighted music or game files are bundled with this repository or installer.** Music streams on the fly from public web archives and personal streaming accounts. The only bundled audio is a short station-switch sound effect (see [DISCLAIMER.md](DISCLAIMER.md)).
> - **Notice of Ephemeral Status**: Because this fan project exists in an intellectual property grey zone, this repository or project may be taken down or deleted at any time upon request from valid rights holders.
>
> For full details, please read our [Legal Disclaimer](DISCLAIMER.md).

---

## Overview

TuneWheel brings the Vice City radio dial straight to your Windows desktop. Designed specifically for gaming and multi-monitor setups, it acts as a lightweight, floating transparent HUD that you can summon instantly with a hotkey.

<div align="center">
  <img src="docs/assets/preview-radio-wheel.png" alt="TuneWheel Vice City Wheel HUD" width="900" />
  <p><em>The Vice City station wheel overlay running smoothly over Windows.</em></p>
</div>

### Why TuneWheel?

- **True Game Focus Preservation**: The HUD uses native Windows API flags (`WS_EX_NOACTIVATE` and `WS_EX_TRANSPARENT`). It never steals keyboard focus and never alt-tabs you out of full-screen borderless games.
- **Instant Radio Tuning**: Switch seamlessly across 8 classic radio stations with the classic station-switch static while the new station loads.
- **On-Demand Music**: Drill down into YouTube Music playlists and mixes directly from the wheel without opening a browser tab.
- **Discord Rich Presence**: Broadcast live track titles, album cover art, and real-time progress bars to your Discord profile.

### Everything at a glance

| | Feature | What it does |
| :-: | :--- | :--- |
| 🎛️ | **Two visual themes** | Switch between the GTA VI-inspired look (default) and a GTA IV look with its own 6 stations. |
| 🎮 | **Gamepad support** | Hold `LB` to open the wheel, steer with the D-pad or left stick. See [Gamepad Controls](#gamepad-controls). |
| 📱 | **In-game phone** | A GTA V-style smartphone (or a GTA IV keypad handset) to control the player. Press `F5`. |
| 📰 | **Rockstar news** | A news panel and pop-up alert with a short sound. It checks for new items every 15 minutes. You can switch the alerts and their sound off in Settings. |
| 🌍 | **English and French** | The whole app, the first-launch guide, and the website are bilingual. |
| 👋 | **First-launch guide** | A short wizard helps you pick your language, set the volume (with a test sound), connect YouTube Music, and learn the hotkeys. |
| 🔄 | **Update check** | TuneWheel can tell you when a new release is on GitHub. You can turn this off in Settings. |
| 🎚️ | **Your look and feel** | Pick the wheel style (ribbon or circular arc), resize the HUD from 80% to 125%, and show or hide the audio equalizer. |
| 🛡️ | **Tough playback** | The next track preloads, and tracks that fail to load are skipped. |

---

## Visual Tour

<table align="center">
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/preview-ondemand.png" alt="On-Demand Drilldown Navigation" />
      <br />
      <strong>On-Demand Drilldown Navigation</strong>
      <br />
      <em>Select from streaming providers, curated mixes, and your personal playlists with smooth slide animations.</em>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/preview-settings.png" alt="Glassmorphic Settings Dialog" />
      <br />
      <strong>Glassmorphic Settings Dialog</strong>
      <br />
      <em>True backdrop blur with real-time audio volume control, hotkey remapping, and OAuth account connection.</em>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/assets/preview-discord-rpc.png" alt="Discord Rich Presence Card" width="600" />
      <br />
      <strong>Discord Rich Presence Integration</strong>
      <br />
      <em>Displays active track details, station badges, and live progress bars under Discord Listening activity.</em>
    </td>
  </tr>
</table>

---

## Global Hotkeys

Control playback and visibility from anywhere on your PC, even while inside another game or application:

| Action | Primary Hotkey | Alternative Hotkey | Push-to-Show Key |
| :--- | :--- | :--- | :--- |
| **Summon / Hide Radio HUD** | `F8` | `Alt + V` | Hold `Alt + Q` or `Alt + A` |
| **Mute / Unmute Audio** | `F9` | `Alt + M` | — |
| **Open On-Demand Menu** | `F7` | `Alt + O` | — |
| **Open Settings Dialog** | `F10` | `Alt + S` | — |
| **Open / Close Phone** | `F5` | HUD phone button | — |
| **Skip to Track End** (On-Demand) | `F6` | — | — |

> [!TIP]
> The overlay starts muted by default so it never blasts unexpected sound. You can toggle default startup muting in the Settings menu (`F10`).

The GTA IV theme uses a black keypad handset with an amber menu. The default theme uses a GTA V-inspired smartphone with a blue header and an app grid. Both control the same player. On the keypad, `1`–`6` open the matching menu actions, `7`/`9` adjust volume, `8` opens volume, `0` returns home, `*` goes back, and `#` toggles mute.

---

## Radio Stations

TuneWheel streams 8 classic stations with continuous playback emulation:

| Station | Genre | Description |
| :--- | :--- | :--- |
| **Flash FM** | 80s Pop & New Wave | Pop anthems hosted by Toni. |
| **Wave 103** | Synth-pop & Post-Punk | Dark wave and synth-pop hosted by Adam First. |
| **V-Rock** | Heavy Metal & Hard Rock | High-energy guitar rock hosted by Cougar and Lazlow. |
| **Emotion 98.3** | Power Ballads | Romantic soft rock and power ballads hosted by Fernando Martinez. |
| **Fever 105** | Disco, Soul & Funk | Classic groove and disco hosted by Oliver "Ladykiller" Biscuit. |
| **Wildstyle** | Electro & Old School Hip Hop | Classic electro and hip hop hosted by Mr. Magic. |
| **Radio Espantoso** | Latin Jazz & Salsa | Traditional salsa, jazz, and mambo hosted by Pepe. |
| **K-Chat** | Talk Radio & Celebrity Interviews | Satirical talk radio hosted by Amy Sheckenhausen. |

### GTA IV Theme Stations

Choose the GTA IV theme in Settings (`F10`) to swap the wheel for these 6 stations. They play full broadcasts from public web archives.

| Station | Style |
| :--- | :--- |
| **The Classics 104.1** | Old-school hip hop |
| **The Journey** | Ambient and downtempo |
| **Jazz Nation Radio** | Jazz and bebop |
| **The Vibe 98.8** | Soul and R&B |
| **Integrity 2.0** | Street talk radio (Lazlow's show, not music) |
| **Tuff Gong Radio** | Roots reggae |

---

## Gamepad Controls

Plug in a controller and play without touching the keyboard:

| Button | Action |
| :--- | :--- |
| `LB` (hold) | Show the wheel. Release to hide it. |
| D-pad left / right, or left stick | Change station or track |
| `A` | Select / go deeper |
| `B` | Go back |
| `Y` | Switch between Radio and On-Demand |
| `RB`, `X` or `R3` | Mute / unmute |

You can change how fast the wheel scrolls in Settings (150 to 400 ms).

---

## Install and Run

### Option 1: Download Pre-built Installer (Recommended)

1. Go to the [Releases](https://github.com/sofianebel/RRadio/releases) page.
2. Download the latest `TuneWheel_<version>_x64_en-US.msi` or the setup `.exe`.
3. Run the installer and launch TuneWheel.

### Option 2: Build from Source

#### Prerequisites
- Windows 10 or Windows 11
- [Rust](https://rustup.rs/) (stable MSVC toolchain)
- [Bun](https://bun.sh/) (or Node.js 20+)
- Visual Studio C++ Build Tools

#### Steps

1. Clone the repository:
   ```bash
   git clone https://github.com/sofianebel/RRadio.git
   cd RRadio
   ```

2. Install dependencies:
   ```bash
   bun install
   ```

3. Run in development mode:
   ```bash
   bun run tauri:dev
   ```

4. Compile the release executable:
   ```bash
   bun run tauri:build
   ```
   The compiled executable will be located in `src-tauri/target/release/rradio.exe`.

---

## Project Protection and License

TuneWheel is licensed under the **GNU General Public License version 3.0 (GPL-3.0)** with additional terms under Section 7:

- **Strict Copyleft Protection**: Any public fork, modified version, or derivative software must remain free and open source under GPL-3.0. You may not re-license, close the source code, or sell this software as a proprietary product.
- **Trademark Reservation**: The name "TuneWheel", the application logo, and project graphic assets are protected trademarks of the project maintainers. No permission is granted to use TuneWheel trademarks to endorse or promote third-party forks.
- **Warranty Disclaimer**: Software is provided "as is" without warranty of any kind.

See the complete [LICENSE](LICENSE) text and the [Legal Disclaimer](DISCLAIMER.md) for full terms.
For any legal inquiries, trademark questions, or takedown requests, contact the maintainer directly at [Belkessa0102@gmail.com](mailto:Belkessa0102@gmail.com).

---

## Contributing

We welcome community contributions. Please review the following guides before submitting pull requests:

- [Contributing Guidelines](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)

---

<div align="center">
  <sub>Built with passion for radio preservation and seamless gaming UX.</sub>
</div>
