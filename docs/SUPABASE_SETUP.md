# Supabase setup (about 10 minutes, free)

Ledgerly stores your data in **Supabase**: a free hosted Postgres database with sign-in. You create one project, and everyone in the family uses the same project from their own phone with their own account.

You'll end up with two values to send back (or put in `.env`):

| Value | Looks like |
|---|---|
| **Project URL** | `https://abcdefghijklmnop.supabase.co` |
| **anon public key** | a long string starting with `eyJ…` (or `sb_publishable_…` on newer projects) |

Both are safe to put inside the app. The anon key only works within the database's row-level security rules, which `schema.sql` sets up. **Never** share the `service_role` / secret key; Ledgerly doesn't need it.

---

## 1. Create a Supabase account

1. Go to **https://supabase.com** and click **Start your project**.
2. Sign up with GitHub (you already have an account) or with email.

## 2. Create the project

1. Click **New project**.
2. Fill in:
   - **Organization**: your personal one (created automatically).
   - **Project name**: `ledgerly`.
   - **Database password**: click **Generate a password** and save it in your password manager. Ledgerly doesn't need it, but you'll want it if you ever connect to the database directly.
   - **Region**: pick the one closest to both of you. *East US (North Virginia)* or *Central EU (Frankfurt)* both work well for the USA + Germany.
   - **Plan**: Free.
3. Click **Create new project** and wait 1–2 minutes until the dashboard says the project is ready.

> Free projects pause after about a week with no activity. If the app ever says it can't connect, open the dashboard and click **Restore project**. Regular use keeps it awake.

## 3. Create the database tables

1. In the left sidebar, open **SQL Editor**.
2. Click **+ New query**.
3. Open [`supabase/schema.sql`](../supabase/schema.sql) from this repo, select everything (⌘A / Ctrl+A), copy it, and paste it into the editor.
4. Click **Run** (or press ⌘↵ / Ctrl+↵).
5. You should see **Success. No rows returned**. If Supabase warns about "destructive operations", that's the `drop policy if exists` lines; confirm to run it.

Check that it worked: open **Table Editor**. You should see `profiles`, `households`, `household_members`, `categories` (16 rows), `transactions` and `monthly_reports`.

> Run `schema.sql` again whenever the app is updated. It's written to be safe to re-run, and it only adds what's missing.
>
> **Set up before December 30, 2026?** Run [`supabase/patches/2026-12-30-security.sql`](../supabase/patches/2026-12-30-security.sql) the same way. It closes a hole that could let someone outside your household change its invite code and join. Updating the app doesn't do this for you. Your entries aren't touched, and the results should all say **OK**. Running the current `schema.sql` makes the same changes.

## 4. Configure sign-in

Open **Authentication** in the sidebar.

### 4a. Email confirmation (important for your brother)

Supabase's built-in email sender only delivers to members of your Supabase organization, and only a few emails per hour. Pick one option:

- **Simplest (recommended for family use):** **Authentication → Sign In / Providers → Email** → turn **Confirm email** **off** → **Save**. You and your brother can then sign up and use the app immediately.
- **Keep confirmation on:** either invite your brother's email to your organization (**Organization settings → Team → Invite**), or set up a free email provider such as Resend or Brevo under **Authentication → Emails → SMTP Settings**.

### 4b. Redirect URL (for "forgot password" and email links)

1. **Authentication → URL Configuration**.
2. Under **Redirect URLs**, click **Add URL**, enter `ledgerly://**`, and save.

### 4c. 6-digit codes in emails (optional but helpful)

**Authentication → Emails → Templates**. In **Confirm signup** and **Reset Password**, add this line to the message body:

```
Or enter this code in the app: {{ .Token }}
```

The code then works even if the email is opened on a computer instead of the phone.

### 4d. Google sign-in (optional, can do later)

Email and password sign-in works without this. The full steps for Google are in the README's **Auth setup** section. For the Android APK you'll also need the signing certificate's SHA-1, which the build prints.

## 5. Copy the two values

1. Click the **gear icon (Project Settings)** at the bottom of the sidebar → **API** (on newer dashboards: **API Keys** / **Data API**).
2. Copy the **Project URL**.
3. Copy the **anon public** key (or the **publishable** key on newer projects).

Then either:

- **Send them to Claude in chat**, and the APK gets built with them, or
- Put them in a `.env` file at the project root yourself:

  ```
  EXPO_PUBLIC_SUPABASE_URL=https://abcdefghijklmnop.supabase.co
  EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
  EXPO_PUBLIC_LLM_PROVIDER=none
  ```

  `EXPO_PUBLIC_LLM_PROVIDER=none` makes Jarvis use the on-device parser. To use the free AI parser, see "Turning on the LLM" in the README.

## 6. After you both install the app

> **If the APK didn't have the values built in,** the first screen asks for the Project URL and anon key. Enter them on one phone, then send the other phone a link from **Profile → Share app setup link** that fills them in (check it's from you, then tap **Connect**). Household invites also include it.

1. Each of you **signs up** with your own email.
2. On first launch, pick your **country**: United States (USD) for you, Germany (EUR) for your brother. Your personal views, statements and new entries use that currency.
3. One of you goes to **Profile → Create household** and picks the household's currency. The other joins with the **invite code** (Profile → Join with invite code).
4. Entries you share with the household are converted into the household currency at that day's official ECB exchange rate, so family totals stay correct across dollars and euros.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Invalid login credentials" right after sign-up | Email confirmation is still on: confirm the email, or turn it off (step 4a). |
| Brother never receives the confirmation email | Built-in mailer limit: see step 4a. |
| "Categories are missing" when saving an entry | `schema.sql` didn't run completely: run it again (step 3). |
| App can't connect after a quiet week | The project was paused: open the dashboard and click **Restore project**. |
| "permission denied" errors | You copied the wrong key or an old schema: use the **anon/publishable** key, then re-run `schema.sql`. |
