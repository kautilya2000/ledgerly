# Contributing to Ledgerly

Thanks for helping out! This guide covers local setup, how the code is organised, and what a good pull request looks like.

## Ground rules

- **Free tier only.** Every dependency and service must be free and open source, or have a usable free tier. No paid APIs.
- **Privacy first.** Financial data stays in the user's Supabase project. Don't add analytics, trackers or third-party SDKs that send user data anywhere.
- **No secrets in the repo.** Only public values (`EXPO_PUBLIC_*`, the Supabase anon key) may ship in the app. LLM keys and the Supabase `service_role` key belong in Supabase Edge Function secrets.
- Be kind in issues and reviews.

## Getting started

Requirements:
- **Node 22.18+**: the test runner uses Node's built-in TypeScript support.
- **Xcode** (iOS) and/or **Android Studio** (Android SDK + JDK 17–21).
- A free **Supabase** project. See [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).

Install dependencies and create your environment file:

```bash
npm install
```

```bash
cp .env.example .env
```

Fill in `.env`, then run a development build. Expo Go can't load the native modules (speech recognition, Siri intents, the widget).

```bash
npx expo run:ios
```

```bash
npx expo run:android
```

## Before you open a pull request

CI runs these on every push. Please run them locally first:

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npx expo-doctor
```

- If you changed native configuration (`app.config.ts`, `plugins/`, `app-intents/`), rebuild with `npx expo prebuild --clean` and check that the app still builds on the platform you changed.
- If you changed `supabase/schema.sql`, keep it **idempotent**: `create … if not exists`, `create or replace`, `drop policy if exists`. Existing users re-run the whole file to upgrade, so it must be safe to re-run. Mirror any column or function changes in `src/types/database.ts`.

## Project layout

| Path | What lives there |
|---|---|
| `app/` | Expo Router screens. `(auth)` = signed out, `(app)` = signed in, `(app)/(tabs)` = main tabs |
| `src/domain/` | **Pure TypeScript logic** (no React Native imports): category engine, merchant directory, voice parser, statement HTML, currency rules. Unit-tested. |
| `src/services/` | Talking to the outside world: Supabase, speech, notifications, files, sharing |
| `src/stores/` | zustand stores (session, households, ledger, statements, device settings, tour) |
| `src/components/` | UI. `ui/` holds the design-system primitives; build on them rather than styling from scratch |
| `src/theme/` | Design tokens. Use `useTheme()` colours; never hard-code hex values in components |
| `supabase/` | `schema.sql` (tables, RLS, RPCs) and the `parse-intent` Edge Function |
| `app-intents/` | Swift App Intents for Siri (compiled into the iOS app) |
| `plugins/` | Expo config plugins (Android shortcuts, widget, CocoaPods workaround) |
| `tests/` | `node:test` suites for `src/domain` and the SQL schema |

## Writing code

- **TypeScript strict.** No `any`. Prefer narrowing over casts.
- **Logic goes in `src/domain/`** wherever possible, so it can be tested without a device. Screens should stay thin.
- **Money:**
  - Store amounts as `numeric(14,2)` in the database.
  - Round with `roundMoney()`.
  - Format with `formatMoney()`, or the `<Money>` component for display (tabular numerals, credit/debit colours).
  - Never add amounts in different currencies without converting them (see `src/domain/currency.ts`).
- **Dates:** use the helpers in `src/utils/date.ts`. Calendar dates are `YYYY-MM-DD` in the user's local time; never build them with `toISOString()`.
- **Accessibility:**
  - Every pressable needs an `accessibilityRole` and label.
  - Touch targets are at least 44 pt.
  - Respect both dark and light themes.
- **Haptics and motion:** use `expo-haptics` for confirmations and the `motion` tokens for animations. Keep animations short.
- **Errors:** run thrown errors through `toAppError()` so users see a readable message.

## Tests

- Tests live in `tests/*.test.mjs` and import TypeScript directly. `tests/support/` maps the `@/` alias and stubs React Native-only modules.
- Add a test with every change to `src/domain/` or `supabase/schema.sql`. Cover the bug or behaviour, not just the happy path.

## Commits and pull requests

- Use small, focused commits with present-tense messages ("Add Euro formatting for statements").
- In the PR, describe **what** changed and **why**, and how you tested it (device or simulator, platform).
- Include screenshots or a short screen recording for UI changes, in dark and light mode.
- Link the issue it fixes, if there is one.

## Reporting bugs

Open an issue with:
- device and OS version
- app version (Profile → bottom of the screen)
- steps to reproduce
- what you expected, and what happened

**Never** include real financial data, passwords or keys in issues or screenshots.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
