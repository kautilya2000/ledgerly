# Ledgerly — Personal & Family Expense Tracker

[![CI](https://github.com/kautilya2000/ledgerly/actions/workflows/ci.yml/badge.svg)](https://github.com/kautilya2000/ledgerly/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/kautilya2000/ledgerly)](https://github.com/kautilya2000/ledgerly/releases/latest)

Expo (SDK 58, React Native 0.88, TypeScript) app for iOS and Android: debit expenses and salary credits, the "Hey Jarvis" voice assistant, family households, and a monthly PDF statement generated on the 1st. It uses free tiers and open-source packages only.

## Download

**Android:** [**Download Ledgerly-1.0.10.apk**](https://github.com/kautilya2000/ledgerly/releases/download/v1.0.10/Ledgerly-1.0.10.apk) (87 MB, Android 7.0+). Install notes are on the [release page](https://github.com/kautilya2000/ledgerly/releases/latest), and the steps are under [Installing the Android APK](#installing-the-android-apk) below.

On first launch the app asks you to connect to your family's free Supabase project: see [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). iOS has no prebuilt download; build it from source with `npx expo run:ios`.

## How Jarvis works

Jarvis turns one spoken sentence into a saved transaction. An LLM does the understanding, and deterministic code around it keeps the result safe to write to the database.

```mermaid
flowchart LR
    A[Speech on device] --> B[Transcript]
    B --> C{Online and LLM configured?}
    C -- yes --> D[parse-intent Edge Function<br/>Gemini or Groq, JSON schema output]
    C -- no, or 6 s timeout --> E[Offline parser<br/>src/domain/voiceParser.ts]
    D --> F[Server-side validation<br/>categories, dates, amount, confidence 0 to 1]
    F --> G[Merge with offline parse<br/>transcript amount wins on conflict]
    E --> H{Confidence of 85% or more?}
    G --> H
    H -- yes --> I[Save to Supabase, with RLS and client_ref]
    H -- no --> J[Ask the user to confirm]
```

- **Structured output, then validation.** The model must answer in a fixed JSON schema, and the Edge Function still checks every field before the app sees it.
- **No made-up amounts.** If the model's amount differs from the figure you said, the app keeps your figure and asks you to confirm.
- **Always works.** No network, no key, or a slow model falls back to the offline parser, so logging never depends on the LLM.
- **Safe writes.** Row-level security keeps each household's data apart, and a `client_ref` on every voice entry stops duplicates. The LLM key lives in Supabase secrets, never in the app.

The full details are under [Jarvis voice assistant](#jarvis-voice-assistant).

## Project layout

```
app/                         Expo Router routes (file-based navigation)
  _layout.tsx                Providers, auth bootstrap, route guards, biometric gate
  (auth)/                    sign-in, sign-up, verify (6-digit code), forgot-password
  (app)/(tabs)/              Signed-in tabs: Home, Analytics, Reports, Profile (+ center Jarvis orb)
  (app)/transaction/editor   Add / edit sheet for expenses and salary/income
  (app)/transactions         All activity: search, filter, day groups, infinite scroll
  (app)/jarvis               "Hey Jarvis" voice sheet (waveform, live transcript, confirm/undo)
  (app)/shortcut             Target of Android launcher shortcuts / Google Assistant
  (app)/report-range         "Generate Custom Date Range PDF" sheet
  (app)/household/           create, join, manage (invite code, members, roles, leave)
  (app)/account/             edit profile (name, photo), change password
  (app)/settings/currency    Currency picker
  auth/callback.tsx          Deep link for email confirmation / reset links
  reset-password.tsx         "Set new password" after a reset link or code
  join/[code].tsx            Deep link for family invites (ledgerly://join/ABCD2345)
src/
  theme/                     Design tokens + ThemeProvider + makeStyles
  components/ui/             Text, Money, Card, Button, Screen, TextField,
                             SegmentedControl, ListRow, Avatar, InlineMessage
  components/category/       CategoryIconEngine (merchant logo + category badge)
  components/charts/         Animated SVG donut + income/expense trend bars
  components/dashboard|transactions|navigation/   BalanceCard, TransactionRow, GlassTabBar, JarvisOrb
  components/auth|household|security/   Feature components (BiometricGate, …)
  domain/                    Pure logic: categoryEngine, merchants, voiceParser (offline NLP), numberWords, voiceReplies,
                             statementHtml (PDF template)
  components/voice/          VoiceWaveform, AppIntentHandler (Siri → Jarvis)
  components/tour/           Guided tour overlay + steps
  components/setup/          First-launch Supabase connection screen
  widget/                    Android home-screen widget (UI, headless task, sync)
  components/reports/        StatementCard, StatementReadyBanner
  services/                  auth, profile, households, biometrics, transactions, categories, analytics, reports
  stores/                    zustand: session, household (+ view mode), ledger, categories, toasts, device settings
  hooks/                     useAuthBootstrap, useLedgerScope/useLedgerSync (realtime), useAnalytics, …
  lib/ constants/ types/ utils/
supabase/schema.sql          Tables, enums, RLS policies, RPCs, realtime, storage bucket
supabase/patches/            Fixes for databases that are already set up
supabase/functions/parse-intent   Edge Function: free LLM (Gemini / Groq) → transaction JSON
app-intents/                 Swift App Intents for Siri & Shortcuts (compiled into the iOS app)
plugins/                     Config plugins: Android shortcuts + Assistant App Actions; CocoaPods fix for inline modules
scripts/                     Placeholder icon generator (no dependencies)
tests/                       `npm test`: pure logic + schema.sql run in PGlite (real Postgres in WASM)
.github/workflows/ci.yml     CI on every push / PR: Expo config check, typecheck, tests
```

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Create a free Supabase project** and run `supabase/schema.sql` in it. The step-by-step guide is in [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).
3. **Configure the environment**
   ```bash
   cp .env.example .env
   ```
   Fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API). The Google values are only needed for Google Sign-In (Phase 2).
4. **Run on a device or simulator.** Speech recognition, Google Sign-In and App Intents are native modules, so the app needs a development build. Expo Go won't work.
   ```bash
   npx expo run:ios
   ```
   ```bash
   npx expo run:android
   ```
5. **Configure auth** as described in the Auth setup section below.

## Auth setup (Supabase dashboard)

**1. Redirect URL.** Go to Authentication → URL Configuration and add `ledgerly://**` to *Redirect URLs*. Email confirmation and reset links come back to the app through `ledgerly://auth/callback`.

**2. Codes in emails.** Go to Authentication → Emails → Templates. In both **Confirm signup** and **Reset password**, add a line such as `Or enter this code in the app: {{ .Token }}`. Links only work on the phone that asked for them. The 6-digit code works when the email is opened on another device.

**3. Email delivery.** Supabase's built-in mailer only sends to your project's team members, and it has a low hourly limit. For real users, set a free SMTP provider under Authentication → Emails → SMTP Settings. Resend and Brevo both have free tiers.

**4. Google Sign-In.**
1. In Google Cloud Console → Credentials, create three OAuth client IDs:
   - **Web application:** Supabase uses this one.
   - **iOS:** bundle ID `com.ledgerly.app`.
   - **Android:** package `com.ledgerly.app` plus your signing key's SHA-1, from `cd android && ./gradlew signingReport`.
2. In Supabase → Authentication → Providers → Google:
   - Enable the provider and paste the **Web** client ID and secret.
   - Under *Authorized Client IDs*, list the Web, iOS and Android client IDs, separated by commas.
   - Turn on **Skip nonce check**. The free iOS Google SDK adds a nonce that the app can't forward.
3. In `.env`, set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` (the reversed iOS client ID). Then run `npx expo prebuild --clean`.

The Google button only appears when `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is set.

**How the pieces behave**
- **Session storage:** the session lives in the Keychain/Keystore. Tokens refresh only while the app is in the foreground.
- **Biometric lock:** this is a per-device setting under Profile → Security. You must pass Face ID or fingerprint once to turn it on, and the device passcode always works as a fallback. The app locks on cold start and after it has been in the background longer than the chosen delay. While the lock is on, a privacy cover hides balances in the app switcher.
- **Family sharing:**
  - Create a household and share the invite link or code.
  - Anyone who opens `ledgerly://join/<code>` while signed out is sent to sign in first, then returned to the invite to finish joining.
  - Owners and admins can rename the household, rotate the code and remove members. Owners can also change roles.
  - The last owner can't leave while other members remain.
  - The Personal/Family toggle on Home is saved on the device. It falls back to Personal when you have no household.

## Ledger, icons & dashboard

**Category icons.** `CategoryIconEngine` decides what each entry shows:
- **Known merchant:** about 200 US, Indian and German brands map to a website. For these it shows the logo from Google's free favicon service (DuckDuckGo's icon if Google has none), with a small category badge in the corner.
- **Any other brand:** an expense description that looks like a brand ("Ameren Power Bill", "First Watch", "GQT Movie") is searched once in Clearbit's free company directory, and the website it finds gives the logo. Only the description is sent, never amounts, dates or income; everyday words ("Coffee", "Room Rent", "Water") are never sent. Each answer is remembered on the phone (`src/services/brandLogos.ts`).
- **An item named:** "Coffee", "Pizza", "Movie" and similar get their own symbol in the category's colour, when it fits the category.
- **Everything else:** the category symbol in its colour, for example Fuel (amber), Medication (teal), Groceries (blue), Dining (coral), Utilities (purple), Rent (indigo) and Salary (green).
- **Doctor or hospital visits** get a pulse icon instead of a pill.

**Automatic category.** Keyword rules in `src/domain/categoryEngine.ts` pick the category from the merchant and notes, checked in a fixed order:
- "Sam's Club for fuel" is Fuel, but "Sam's Club" on its own is Groceries.
- "Walmart pharmacy" is Medication.
- "gas bill" is a utility.
- "Las Vegas" doesn't match "gas".

The offline voice parser uses the same rules.

**Entries:**
- Add one from **Add income / Add expense** on Home, by long-pressing the centre orb, or by voice (tap the orb).
- Swipe a row left to **Edit** or **Delete**. Deleting is a soft delete with an **Undo** toast.
- In the Family view you can only change your own entries. Other people's entries open read-only.

**Dashboard figures:**
- **Net balance:** all credits minus all debits up to the end of this month.
- **Salary credited / debit spent / savings rate:** this month only.

Supabase Realtime keeps Home up to date when a family member logs something.

**Currencies.** Totals are added up in the currency of the current view: your profile's for Personal, the household's for Family. Entries recorded in another currency are not converted.

**Tests.** `npm test` uses Node's built-in test runner and needs Node 22.18 or newer. It covers:
- the category engine, merchant matching, amount parsing, the voice parser, the statement template and currency rules;
- `supabase/schema.sql` itself, run inside PGlite with a USD member and a EUR member sharing a household. That checks balances, conversion, privacy rules and the safeguards.

> Phase 3 adds the native `@react-native-community/datetimepicker`. Rebuild your development build with `npx expo run:ios` or `npx expo run:android`. If you ran `schema.sql` before, run it again to add the `get_top_merchants` function. The script is safe to re-run.

## Jarvis voice assistant

**Ways to start it:**
- **Tap the orb.** Jarvis listens, shows your words as you speak, works out the entry and saves it. Long-press the orb to open the manual form instead.
- **Hands-free "Hey Jarvis"** (Profile → Jarvis voice assistant). While the app is open on a main tab, the phone's speech recognizer keeps listening for the wake phrase.
  - Saying the whole command in one breath logs it straight away, e.g. "Hey Jarvis, $5 coffee at Starbucks".
  - It pauses on forms, while Jarvis is open, and behind the biometric lock.
  - Neither iOS nor Android lets apps listen in the background, so outside the app use Siri or the Assistant (below).
- **Speak English, Telugu or Hindi** (Profile → Jarvis language, or the language chip at the top of Jarvis). Telugu and Hindi are translated to English on the phone with Google ML Kit, then understood as usual; translated entries always ask you to confirm. The first command downloads a free language pack (about 30 MB, once); after that it works offline.
- **Siri** (iOS 16.4+): say "Hey Siri, log an expense in Ledgerly" or "…add income in Ledgerly". Siri asks "What did you spend, and where?", then opens Jarvis with your answer. These actions also show up in the Shortcuts app.
- **Android:** long-press the app icon for **Log by voice**, **Add expense** and **Add income**. Any of them can be pinned to the home screen. Google Assistant's built-in "open app feature" also works: "Hey Google, open log expense in Ledgerly". Assistant only recognises it once the app is published on Google Play; before then, test it with the App Actions Test Tool plugin for Android Studio.

**What Jarvis does with what you say:**
1. **Speech to text** happens on the device with `expo-speech-recognition`. On iOS it runs fully offline where the phone supports it.
2. **Understanding the sentence.** If the `parse-intent` Edge Function is deployed, a free LLM (Gemini Flash-Lite or Groq gpt-oss-20b) returns structured JSON. Otherwise, or when offline or slow (6-second limit), the built-in parser in `src/domain/voiceParser.ts` handles it.
   - The offline parser understands spoken numbers ("twenty bucks", "two lakh"), dates ("yesterday", "last Friday", "on the 3rd"), payment methods and merchant names.
   - If the LLM disagrees with an amount you said explicitly, Jarvis uses your figure and asks you to confirm.
3. **Saving.** At 85% confidence or higher, Jarvis saves immediately and says the result aloud, e.g. "Logged $50 debit at Sam's Club under Fuel". Below that, it asks you first. You can always **Undo** or **Edit**.
4. **No duplicates.** Each voice entry carries a `client_ref` (the Siri request id, or a fresh UUID), so a replayed request or a double tap can't log it twice.

**Turning on the LLM (optional):**
```bash
supabase functions deploy parse-intent
```
```bash
supabase secrets set LLM_PROVIDER=gemini GEMINI_API_KEY=your-key
```
For Groq, set `LLM_PROVIDER=groq GROQ_API_KEY=…` instead. You can override the model with `GEMINI_MODEL` or `GROQ_MODEL`. To skip the LLM entirely, set `EXPO_PUBLIC_LLM_PROVIDER=none` in `.env`. The keys stay in Supabase and are never part of the app.

> **CocoaPods note:** Expo's inline modules (used for the Siri intents) add a project attribute that CocoaPods' Xcodeproj gem (1.28.1) rejects on any later `pod install`. `plugins/withSyncedGroupPodfileFix.js` strips that cosmetic attribute at the top of the generated Podfile. Remove the plugin once Xcodeproj supports it.

> Phase 4 adds native code: the Swift intents in `app-intents/` and the Android shortcuts plugin. Rebuild with `npx expo prebuild --clean` and then `npx expo run:ios` or `npx expo run:android`. If you ran `schema.sql` earlier, run it again to add the `client_ref` column.

## Countries & currencies

- **Your country sets your currency.** On first launch you pick your country, and it sets your currency and how numbers are written: United States gives `$1,234.56`, Germany gives `1.234,56 €`. Change it any time in **Profile → Country & currency**. Entries you already logged keep their original currency.
- **Every entry is recorded in its author's currency.** A family can mix currencies, for example one member in the USA and one in Germany.
- **Households have one currency,** chosen when the household is created. When someone shares an entry in a different currency, the app fetches that day's official **European Central Bank** rate from Frankfurter (free, no key). It stores the rate and the converted amount with the entry.
- **Family totals add like with like.** The Family view, Analytics and family statements all use the converted amounts. Each converted row also shows its original amount ("€100.00 · ≈ $109.90").
- The free currency-api on jsDelivr covers currencies the ECB doesn't publish (AED, SAR). Offline, the last known rate is used.

## Guided tour

On a phone's first visit to Home, a short spotlight tour points out the balance card, the Personal/Family switch, quick add, the Jarvis orb, Analytics, Reports and Profile. **Skip tour** is available on every step. Replay it from **Profile → Replay guided tour**.

## Android Auto

**Profile → Log from Android Auto** turns on a “Jarvis” conversation. When your phone connects to Android Auto, Jarvis sends a fresh greeting so the conversation shows up in the car (Android Auto only lists messages from the current drive). Open it and reply by voice, even while driving, e.g. “50 dollars at Sam’s Club for fuel”: Jarvis saves it straight away and the car reads back “Logged $50 debit at Sam’s Club under Fuel”. Reply “undo that” to remove the last one (a single word like “undo” is easily misheard in the car). Jarvis is only in your notifications during a drive: opening Ledgerly outside the car, or the car disconnecting, removes it.

It's a standard messaging notification with a voice-reply action (`modules/car-jarvis`); the reply runs a background task that parses and saves it (`src/services/quickLog.ts`). Ledgerly notices the drive starting from the car's Bluetooth connection, so Android 12+ asks for the **Nearby devices** permission; without it, open Ledgerly once on the phone after connecting. Because Ledgerly isn't on Google Play, Android Auto only shows its messages after a one-time switch: Android Auto settings → tap **Version** 10 times → ⋮ → **Developer settings** → enable **Unknown sources**.

## Android home-screen widget

**Profile → Add Jarvis mic to home screen** pins a one-cell mic icon, the same size as an app icon, using Android's pinned-shortcut API (`modules/home-shortcut`). Tapping it opens a small Jarvis card **over the home screen** (not the full app): it listens, saves the entry and closes itself. The card shows only what you said and the entry being saved, so it works without the biometric unlock (`src/quick-capture/`, `plugins/withQuickCapture.js`). Some phones (vivo, Xiaomi) block this until you allow **Home screen shortcuts** for Ledgerly in Settings → Apps → Ledgerly → Permissions.

There's also a home-screen widget: long-press the home screen → **Widgets** → **Ledgerly** → **Hey Jarvis**. It asks for one cell, but some launchers (vivo's included) give every third-party widget at least 2×2 cells, which is why the pinned shortcut exists.

For privacy the widget shows **no balances, amounts or names**, because anyone holding the phone can see the home screen, and the app keeps no copy of your totals for it. Android widgets can't use the microphone themselves, so the tap opens the app's voice sheet. See `src/widget/`.

## Installing the Android APK

**Quickest:** download [Ledgerly-1.0.10.apk](https://github.com/kautilya2000/ledgerly/releases/download/v1.0.10/Ledgerly-1.0.10.apk) from the [latest release](https://github.com/kautilya2000/ledgerly/releases/latest) on the phone, then go to step 3.

1. Or build it yourself (needs Android Studio's SDK and JDK 17–21):
   ```bash
   npx expo prebuild --platform android --clean
   ```
   ```bash
   cd android && ./gradlew assembleRelease
   ```
   The APK is written to `android/app/build/outputs/apk/release/app-release.apk`.
2. Send the APK to each phone, for example through Google Drive, email or a USB cable.
3. On the phone, open the file. Allow **Install unknown apps** for the app you opened it from when Android asks, then tap **Install**.
4. On first launch the app connects to Supabase:
   - **If the APK was built with `.env` values,** it connects automatically.
   - **If not,** it asks for the Project URL and anon key, or a **setup link**. Anyone already connected can send that link from **Profile → Share app setup link**, and household invites include it too.

> **About the signing key:** this release build is signed with the React Native template's debug key, which is public. Android therefore can't tell a real Ledgerly update from one somebody else built, so only install APKs from this repository's [releases page](https://github.com/kautilya2000/ledgerly/releases), never from a link or message. It also isn't suitable for the Play Store.

## Monthly statements (PDF)

**What the PDF contains** (`src/domain/statementHtml.ts`, rendered with `expo-print`; US Letter for USD/CAD, A4 otherwise):
- **Header:** app branding, the account holder or household name, the statement period (e.g. "November 1 – November 30, 2026") and a reference number.
- **Summary cards:** Opening Balance, Salary Credited (+), Debit Expenses (−), Net Savings with savings rate, and Closing Balance.
- **Spending by category:** an inline SVG bar chart, plus spending and income tables with percentages.
- **Itemized ledger:** Date, Type, Merchant/Source, Category, Entry (Voice/Manual), Amount and running Balance, ending at the closing balance. Family statements add a "Logged by" column.
- All user text is HTML-escaped, and the page is forced to light colours so it prints the same on every device.

**Automation:**
- A repeating local notification fires on the **1st of every month at 9:00 AM**. iOS uses a calendar trigger (`day: 1, hour: 9, minute: 0, repeats: true`) and Android a monthly trigger.
- Every time the app opens or comes back to the front (on the 1st or any later day), it checks whether last month's **personal** and **family** statements exist. Any missing statement with activity is generated in the background and announced on Home: "Your November 2026 Family Financial Report is Ready".
- Tapping the notification opens **Reports**.
- Local notifications can't run code, so the PDF is built when you open the app.
- Turn this off with **Reports → Monthly statement on the 1st**. That also cancels the reminder.

**Reports tab:**
- **Monthly history** lists every month with entries, with its income and spending. Tap a month to see its entries. Months stay there after they end: only the totals on Home start again on the 1st.
- **PDF statements** lists every statement, each with **Share with Family**, **View** and **Save**.
- **Share with Family** opens the native share sheet (WhatsApp, Mail, Messages, AirDrop, Telegram, …).
- **View** opens Quick Look on iOS or the system PDF viewer on Android, falling back to the print preview.
- **Save:**
  - On Android you pick a folder such as Downloads once, and the app remembers it.
  - On iOS, statements already appear in **Files → On My iPhone → Ledgerly**, and the share sheet's "Save to Files" can copy them elsewhere.
- **Custom date range** (presets or any two dates) and **Month to date** generate a PDF on demand and open the share sheet.

**Storage and duplicates:**
- PDFs live on the device. The `monthly_reports` table keeps the archive.
- If a PDF is missing (new phone, reinstall), it's rebuilt from the ledger when you open it.
- A unique index allows only one automatic statement per user, scope and month, so two devices can't create duplicates.

> Phase 5 changes native config: iOS Files-app access is turned on. Rebuild with `npx expo prebuild --clean`.

## Database model

| Table | Purpose |
|---|---|
| `profiles` | One row per user (created by a trigger on sign-up). Holds name, profile photo (a small JPEG data URI, so no Storage bucket is needed), currency, active household and the monthly-report setting. Device-only settings stay on the phone |
| `households` | Family workspace with an 8-character invite code (no ambiguous 0/O/1/I/L) |
| `household_members` | Membership join table with roles `owner` / `admin` / `member` |
| `categories` | 16 system categories plus optional user or household custom ones |
| `transactions` | Ledger. Type is `debit` or `credit`. Amounts are `numeric(14,2)`. Records `created_via` (voice/manual), the voice transcript and parse confidence, and uses soft delete |
| `monthly_reports` | Metadata for generated PDFs. A unique index allows one auto statement per user, scope and month |

**Sharing rule:** if a transaction's `household_id` is NULL, only its author can see it. If it is set, every member of that household can read it. Only the author can edit or delete it. RLS enforces this on every table.

**RPCs:**
- Households: `create_household`, `join_household`, `leave_household`, `remove_household_member`, `set_household_member_role`, `regenerate_invite_code`
- Reporting (run under the caller's RLS): `get_period_summary` (opening/closing balance, savings rate), `get_category_breakdown`, `get_monthly_trend`, `get_top_merchants`

## Roadmap

- [x] **Phase 1:** structure, dependencies, schema + RLS, design system
- [x] **Phase 2:** Email/Google auth, biometric lock, household state
- [x] **Phase 3:** CategoryIconEngine, merchant logos, manual entry, Home dashboard, Analytics
- [x] **Phase 4:** Jarvis voice modal, LLM + offline parser, Siri App Intents, Android shortcuts
- [x] **Phase 5:** 1st-of-month scheduler, PDF statement, download + family share

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Kautilya Kankipati
