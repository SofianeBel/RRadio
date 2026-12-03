---
name: verify-rradio
description: Drive and verify TuneWheel (repo RRadio), the Tauri v2 + React 19 transparent Windows radio overlay, through its real UI with Playwright in the Vite dev page, plus live-process checks for native-only behaviour (click-through, global hotkeys, tray, news window). Use before every commit that touches src/ or src-tauri/, and whenever a claim about app behaviour needs proof.
---

# Verify TuneWheel (RRadio)

Drive the real app the way a user does and prove behaviour with evidence. The
display name is TuneWheel; internal ids (`rradio`, `rradio_gta6_settings_v1`,
`rradio.exe`) were kept on purpose. The browser surface is the exact production
React DOM served by Vite. Native-only behaviour is checked on a live `rradio.exe`.

## Launch

### Dev server (all browser drives)

Check `5173` first. If something already listens there and this run did not start
it, do not claim it (see Isolate).

```powershell
bun run dev --host 127.0.0.1 --port 5173 --strictPort
```

Run it in the background and keep its task id or PID. Ready signal: HTTP `200`
on `http://127.0.0.1:5173/` (about 2 s). Run every Node script from the repo
root so `node_modules` resolves.

### Native binary (Win32-only behaviour, and before claiming a frontend change shipped)

Frontend assets are embedded in the exe at compile time, so a stale binary proves
nothing about current `src/`:

```powershell
bun run build
cargo build --release --manifest-path src-tauri/Cargo.toml
$p = Start-Process .\src-tauri\target\release\rradio.exe -PassThru; $p.Id
```

Ready signal: that PID is in `Get-Process -Id <pid>` and answers `F8`. Only
start it when no other `rradio.exe` runs (global hotkeys collide).

## Doctor

Read-only, run before the first drive and after any surprise:

```powershell
node scripts/verify-rradio.mjs doctor
```

Checks: dev server answers on 5173, debug exe present, audio manifest track count
(139 today), and that a headless browser really launches. Playwright's pinned
browser build is used when downloaded, otherwise the installed Google Chrome
(`channel: 'chrome'`). Require `PASS`.

## Isolate

- One native `rradio.exe` at a time. One owner per dev-server port: a foreign
  process on 5173 means non-mutating checks only, and never shutting it down.
- Playwright input goes to the driven page only. Never send OS-wide keys while
  the user's own overlay is running, and never drive an overlay the user is using.
- Each drive uses a throwaway browser context, so `localStorage` seeding never
  touches the user's profile. Native drives use a throwaway
  `WEBVIEW2_USER_DATA_FOLDER`.

## Drive

Read [features/README.md](features/README.md), then drive the matching feature.
Every drive presses real keys or clicks real labels, asserts state, then
screenshots; it exits non-zero when the expected state is absent.

```powershell
node scripts/verify-rradio.mjs drive radio-wheel         # ~3 s
node scripts/verify-rradio.mjs drive settings-dialog     # ~3 s
node scripts/verify-rradio.mjs drive ondemand-drilldown  # ~3 s
node scripts/verify-rradio.mjs drive discord-rpc         # ~4 s
node scripts/verify-rradio.mjs drive localization        # ~6 s
node scripts/verify-rradio.mjs drive onboarding          # ~7 s
node scripts/verify-rradio.mjs drive oauth-client-id     # ~4 s
node scripts/verify-news.mjs                             # news, browser
```

Smoke test for a commit: `doctor` then `drive radio-wheel` plus the drive of
every feature the diff touches.

Stable handles (from this repo): settings tabs `AUDIO`, `AFFICHAGE`,
`COMMANDES`, `DISCORD RPC`, `SERVICES STREAMING`, `FICHIERS PC`
(`src/components/SettingsDialog.tsx`); station names from `src/data/stations.ts`;
`h1.gta-hud-title` for the on-air station; `data-theme` on `<main>`,
`data-ui-style` on the wheel, `data-phone` on the phone overlay; settings key
`rradio_gta6_settings_v1` (`src/utils/settingsStore.ts`). Visible strings come
from `src/i18n/translations.ts`: when a drive fails on a text locator, check
there first (the TuneWheel rename broke four of them).

Login-gated YouTube flows run without credentials: intercept
`**/youtube/v3/playlistItems**` and `**/youtube/v3/videos` with
`context.route` fixture JSON and seed `localStorage` before reload. Headless
Chromium exposes 2 fake gamepads that phantom-drive selection and mute: stub
`navigator.getGamepads()` to return `[]` in probes. One-off probes are
`scripts/*.tmp.mjs` and get deleted after the run.

## Evidence

Every proof lands under `artifacts/verify-rradio/<feature>/` and survives
cleanup (the folder is untracked). A claim needs the action, the resulting
state the drive asserted, and the side effect: settings read back from
`localStorage`, playback read from the audio element (`currentRadioTrack` in
`src/audio/radioPlayer.ts` is the single source of truth). Name the feature id
and entry point with each artifact. An unreachable path is reported with the
command tried and the unmet precondition, never swapped for another path.

## Eyes

To look at any screen without touching the user's keyboard, mouse or focus:
a headless Playwright page on the dev server at the size you need
(`1920x1080` for the overlay band, `800x600` and `390x700` for narrow checks),
settings seeded in `localStorage` for theme (`overlay.theme`: `gta6`/`gta4`) and
selector (`overlay.uiStyle`: `gta6_ribbon`/`gta_arc`), then `page.screenshot`.
Layout as JSON: `page.evaluate` returning `getBoundingClientRect()` of the
elements under review. Native window styles: `scripts/verify-news-window.ps1`
pattern (HWND style and ex-style read on the owned PID).

## Cleanup

- Stop only what this run started, by task id or PID. Never `taskkill /IM`,
  never kill a port owner you did not start.
- The runner closes its browser on every path, failures included.
- Delete `scripts/*.tmp.mjs`. Never delete `artifacts/verify-rradio/`; confirm the
  evidence still exists after cleanup.
- Clean up after failed iterations too.

## Helpers

- `scripts/verify-rradio.mjs`: `doctor` and `drive <feature>`.
- `scripts/verify-news.mjs` (`--native` for the release exe over CDP) and
  `scripts/verify-news-window.ps1`.
- `takeOver/PROJECT_RECAP.md`: architecture, hotkey map, subsystem handover.
