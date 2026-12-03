# TuneWheel (repo RRadio)

Transparent always-on-top radio overlay for Windows games: 8 Vice City stations streamed from Archive.org, GTA IV stations, On-Demand YouTube Music, Discord Rich Presence, news pop-ups. Display name is **TuneWheel**; internal ids stay `rradio` (crate, exe, `rradio_gta6_settings_v1`, Discord app). Don't rename them.

## Stack and commands

Tauri v2 (Rust, `src-tauri/`) + React 19 + TypeScript + Tailwind + Vite, packaged with Bun. If `bun`/`cargo` don't resolve: `%USERPROFILE%\.bun\bin\bun.exe`, `%USERPROFILE%\.cargo\bin\cargo.exe`.

- Dev page: `bun run dev --host 127.0.0.1 --port 5173 --strictPort`
- Typecheck + build: `bun run build` (about 4 s)
- Native: `cargo build --release --manifest-path src-tauri/Cargo.toml` then `src-tauri\target\release\rradio.exe`
- CI (`.github/workflows/ci.yml`): `bun run build` + `cargo check`. Release fires only on a pushed `v*` tag.

Architecture and subsystem handover: `takeOver/PROJECT_RECAP.md`. Review rules: `REVIEW.md`.

## Verification

Use the `verify-rradio` skill (`.claude/skills/verify-rradio/`) before every commit touching `src/` or `src-tauri/`: `node scripts/verify-rradio.mjs doctor`, then the drive of each feature the diff touches. A web build alone does not prove a shipped change: frontend assets are embedded in the exe, so rebuild the release binary and check the live process before saying it works.

## Rules that cost us before

- The overlay never steals focus or clicks: click-through (`WS_EX_TRANSPARENT`) when hidden, `NOACTIVATE` on every show. It starts muted.
- One source of truth: what plays is the audio element. HUD, phone, queue and Discord read from it; no parallel index kept in sync.
- A global key needs the native `RegisterHotKey` + `tauriBridge.ts` listener, not just a web `keydown`.
- No bundled media, no invented URLs or ids: validate every remote id/URL (HTTP 200) before adding it.
- Never call `new URL()` inline in JSX; precompute with try/catch and a fallback.
- Version bumps touch 5 files: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, the `rradio` entry in `Cargo.lock`, the fallback in `SettingsDialog.tsx`.
- Performance: it runs on top of a game. No janky animation, no polling loop that wakes the CPU for nothing.

## Git

Work lands on `master` as conventional commits (`feat(radio): ...`). `main` is an unrelated history: don't merge or rebase between them. No co-author line, no Claude attribution. End commit messages with `Verified: <what ran>` or `Verified: none - <why>` (Bastion verify gate).

## Memory

You have a `memory/` folder at the project root to keep important context between sessions and track your progress. Read it when you start; keep it current as you work.
