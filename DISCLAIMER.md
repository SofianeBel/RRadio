# Legal Disclaimer and Notices

Please read this document carefully before using, cloning, or contributing to the TuneWheel project.

## Non-Affiliation Notice

TuneWheel is an independent, non-commercial open-source fan project created for preservation, research, and educational purposes.

TuneWheel is **not** affiliated with, sponsored by, authorized by, endorsed by, or in any way officially connected to:

- Rockstar Games, Inc.
- Take-Two Interactive Software, Inc.
- Google LLC or YouTube
- Any of their respective subsidiaries or affiliates

The official Rockstar Games website is located at [rockstargames.com](https://www.rockstargames.com).

## Trademark Attributions

All trademarks, service marks, trade names, product names, and logos appearing in this project are the property of their respective owners:

- "Grand Theft Auto", "GTA", "Vice City", and all related logos are registered trademarks of Take-Two Interactive Software, Inc.
- Radio station names ("Flash FM", "Wave 103", "V-Rock", "Emotion 98.3", "Fever 105", "Wildstyle", "Radio Espantoso", "K-Chat") and character references are intellectual property of Take-Two Interactive Software, Inc.
- "YouTube" and "YouTube Music" are registered trademarks of Google LLC.
- "Discord" is a registered trademark of Discord Inc.

The use of these names, marks, and emulated interfaces is for descriptive, identification, and fan commentary purposes only under fair use principles. Such use does not imply any affiliation, sponsorship, or endorsement.

## Content Hosting and Streaming Architecture

TuneWheel is an interface and audio playback engine. It operates with strict separation of code and external media:

1. **No Proprietary Game Files**: This repository contains no extracted game binaries, scripts, or reverse-engineered game engine code.
2. **No Bundled Music**: This repository and all compiled executable binaries do not host, store, package, or distribute copyrighted music tracks. The only bundled audio is one short station-switch sound effect (`public/sfx/radio-switch.mp3`, about 12 seconds), a fan recording of the in-game radio switch sound. Rights holders can request its removal as described below.
3. **External Stream Endpoints**: Radio playback retrieves audio on the fly from publicly accessible web preservation archives (Archive.org).
4. **On-Demand API Integration**: On-Demand playback connects directly to YouTube Music using standard user authentication (OAuth 2.0 PKCE) or public YouTube embeds. TuneWheel does not download, rip, or bypass access restrictions.

## Ephemeral Status and DMCA Takedown Notice

Fan projects that reference commercial game intellectual property operate in a legal grey zone.

The maintainers acknowledge that Take-Two Interactive Software, Inc. or any copyright owner may request removal of this project.

**Notice to Users and Contributors**:
- This repository, associated releases, and related documentation may be modified, archived, made private, or deleted at any time without notice upon receipt of a formal legal request.
- The project maintainers do not contest the valid trademark and copyright ownership of Take-Two Interactive Software, Inc.

## Notice and Takedown Procedure

If you are a copyright or trademark owner (or an authorized agent) and believe that any content or reference within this project infringes upon your intellectual property rights, please contact the maintainers directly:

- **Direct Legal Contact Email**: [Belkessa0102@gmail.com](mailto:Belkessa0102@gmail.com)
- **GitHub Issue**: Open an issue titled `[Legal / Takedown Request]`.
- Provide specific identification of the claimed copyrighted or trademarked work.
- Provide your contact information and proof of authorization.

Upon receipt of a verified notice, the project maintainers will immediately take down, modify, or delete the requested material in good faith without necessitating formal litigation.
