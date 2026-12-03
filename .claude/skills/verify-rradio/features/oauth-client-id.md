# OAuth client id

## Sub-features

- `oauth-public-id`: the build carries `VITE_GOOGLE_CLIENT_ID` (public id fallback in CI and release workflows).
- `oauth-start`: connecting YouTube Music starts the PKCE flow with no error banner.

## How to get to it (user POV)

Settings (F10) > SERVICES STREAMING > connect YouTube Music, or onboarding step 3.

## Driving it with Playwright

Preconditions: doctor PASS.

`node scripts/verify-rradio.mjs drive oauth-client-id` clicks connect and asserts
that "This version of TuneWheel does not have a public Google Client ID
configured." is absent and that the flow started. Evidence:
`artifacts/verify-rradio/oauth-client-id/`.

## Gotchas

- The check is an absence check: if the banner text changes in the source and not
  in the drive, it passes vacuously. Keep it in sync with `SettingsDialog.tsx` and
  `OnboardingDialog.tsx`.
- The real loopback server (`src-tauri/src/oauth.rs`) only exists in the native
  exe; the browser drive covers the frontend side only.
