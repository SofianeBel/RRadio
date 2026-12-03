# Onboarding

## Sub-features

- `onb-language`: step 1 shows French and English cards; switching retranslates live.
- `onb-volume`: step 2 slider plays a 1-second preview.
- `onb-google`: step 3 shows the Google "unverified app" disclaimer.
- `onb-complete`: finishing sets `hasCompletedOnboarding: true` in `rradio_gta6_settings_v1`.
- `onb-replay`: Settings `onboarding.replayButton` reopens the wizard.

## How to get to it (user POV)

First launch (no saved settings), or Settings (F10) then "REJOUER LE TUTORIEL DE BIENVENUE".

## Driving it with Playwright

Preconditions: doctor PASS. The drive clears `rradio_gta6_settings_v1` in its own context.

`node scripts/verify-rradio.mjs drive onboarding` asserts the step 1 title
(`BIENVENUE SUR TUNEWHEEL` / `WELCOME TO TUNEWHEEL`), the disclaimer text, the
completion flag read back from `localStorage`, and the replay. Evidence:
`artifacts/verify-rradio/onboarding/`.

## Gotchas

- Titles come from `src/i18n/translations.ts`; the TuneWheel rename broke the old literals.
- The wizard blocks every other drive, so the runner sets `hasCompletedOnboarding` before them.
