# Review rules

## Focus
TuneWheel is a transparent always-on-top overlay that runs over games: it must never steal focus, block clicks or lag.
Most past bugs were two copies of the same state drifting apart (what plays vs what the HUD and Discord show).
Native and web halves must both change: a key, a window state or a version lives in Rust and in TS.
Remote media (Archive.org, YouTube ids, logos) rots silently; nothing is bundled, so every URL is a dependency.

## Checklist

### R1 Overlay window styles after every show
- Trigger: `src-tauri/src/lib.rs` diff touching `ShowWindow`, `SetWindowPos`, `set_window_visibility`, `set_settings_window_mode`, hotkey thread handlers or `restore_window_after_oauth`.
- Check: every show path calls `configure_pure_overlay_window` again and shows with `SW_SHOWNOACTIVATE` / `SWP_NOACTIVATE`; `WS_EX_TRANSPARENT` is on when hidden and off when visible. Prove on a live release exe (HWND style read), not in the browser.
- Origin: b21bec3, beb36fd (XP caption and focus steal on focus loss), 136068b (window stuck under the browser after OAuth).
- Last caught: never

### R2 One source of truth for the playing track
- Trigger: diff adds or edits track, station, cover or progress state in `src/App.tsx`, `src/audio/radioPlayer.ts`, `src/components/RadioWheel.tsx`, `PhoneOverlay.tsx` or Discord code.
- Check: displayed track, cover and Discord presence derive from the audio element (`currentRadioTrack` / `activeLiveTrack`), never from a browsed index or a second list kept in sync. Covers derive from `audioUrl` at the data boundary.
- Origin: c419ad0, 8ab83aa (HUD showed a different song than the one playing), 0092d83 (Discord reported the browsed On-Demand track).
- Last caught: never

### R3 Global keys exist on both sides
- Trigger: new key handled in a `keydown` listener in `src/App.tsx` or a component.
- Check: the native exe also registers it (`RegisterHotKey` in `src-tauri/src/lib.rs` emitting an event) and `src/utils/tauriBridge.ts` listens; the web handler is gated with `!isTauri()` so the exe cannot double-toggle.
- Origin: 879ac7c (F5 phone toggle only worked in the browser, never in the running exe).
- Last caught: never

### R4 Hardcoded remote ids and URLs are proven live
- Trigger: diff adds a YouTube video id, playlist id, `logoUrl`, cover URL or Discord asset key.
- Check: each one answers (oEmbed 200 and thumbnail 200 for YouTube, HTTP 200 for images, asset key exists in the Discord app); a fallback ends the chain.
- Origin: e2cac57 (6 of 12 curated mix ids were dead and silently would not play), 6bf9bad.
- Last caught: never

### R5 No secret in source or build fallbacks
- Trigger: diff touches `oauth.rs`, `youtubeMusic.ts`, `.github/workflows/*`, `.env*` or any `client_secret` / token literal.
- Check: no secret literal in code or as a workflow fallback; only the public client id may have a default.
- Origin: 6e990c0 (hardcoded client secret fallback removed).
- Last caught: never

### R6 Visible text changes keep the verify drives honest
- Trigger: diff changes a string in `src/i18n/translations.ts` or a literal shown in a dialog.
- Check: `grep` the old string in `scripts/verify-*.mjs`; a drive that asserts it must be updated in the same change, above all absence checks, which otherwise pass vacuously.
- Origin: TuneWheel rename left four stale literals in `scripts/verify-rradio.mjs`; the `oauth-client-id` absence check kept passing on text that no longer existed.
- Last caught: never

### R7 Version bumps touch five files
- Trigger: diff changes `version` in `package.json` or `src-tauri/tauri.conf.json`.
- Check: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, the `rradio` entry in `src-tauri/Cargo.lock` and the fallback string in `SettingsDialog.tsx` all match.
- Origin: c8c796e and earlier bumps.
- Last caught: never
