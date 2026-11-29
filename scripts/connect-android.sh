#!/usr/bin/env bash
# Connect Ledgerly on a USB-connected Android phone to your Supabase project.
# Asks for the Project URL and anon/publishable key, checks them, and sends a
# setup link to the app over adb. Nothing is stored or printed.
#
#   bash scripts/connect-android.sh            # one phone connected
#   bash scripts/connect-android.sh <serial>   # pick a device from `adb devices`
set -euo pipefail

ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
[ -x "$ADB" ] || ADB="$(command -v adb || true)"
[ -n "$ADB" ] || { echo "adb not found. Install Android platform-tools."; exit 1; }

SERIAL="${1:-}"
if [ -z "$SERIAL" ]; then
  DEVICES=()
  while IFS= read -r line; do DEVICES+=("$line"); done < <("$ADB" devices | awk 'NR>1 && $2=="device" && $1 !~ /^emulator-/ {print $1}')
  if [ "${#DEVICES[@]}" -ne 1 ]; then
    echo "Connected phones:"; "$ADB" devices -l | tail -n +2
    echo "Run again with the phone's serial: bash scripts/connect-android.sh <serial>"
    exit 1
  fi
  SERIAL="${DEVICES[0]}"
fi

echo "Find these in Supabase → Project Settings → API."
read -r -p "Project URL (https://xxxx.supabase.co): " URL
read -r -s -p "anon / publishable key (hidden while typing): " KEY
echo

URL="${URL%/}"
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"

fail() { echo "✗ $1"; exit 1; }
[[ "$URL" =~ ^https://[a-z0-9-]+\.supabase\.co$ ]] || [[ "$URL" =~ ^https://[A-Za-z0-9.-]+\.[a-z]{2,}$ ]] || fail "That doesn't look like a Project URL (https://xxxx.supabase.co)."
[[ "$URL" == *abcd1234* ]] && fail "That's the example URL. Use your own Project URL."
[[ "$KEY" == sb_secret_* ]] && fail "That's the secret key. Use the anon / publishable key instead."
[[ "$KEY" == *rest-of-your-key* || "$KEY" == *"..."* ]] && fail "That's the example key. Paste your full key."
[[ "$KEY" =~ ^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$ || "$KEY" =~ ^sb_publishable_[A-Za-z0-9_-]{10,}$ ]] \
  || fail "That doesn't look like an anon key (starts with eyJ… or sb_publishable_…)."

echo "Checking the project…"
CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H "apikey: $KEY" "$URL/auth/v1/settings" || true)"
case "$CODE" in
  200) echo "✓ Project and key work." ;;
  401|403) fail "The project rejected that key. Copy the anon / publishable key again." ;;
  *) fail "Couldn't reach $URL (HTTP ${CODE:-no answer}). Check the URL and your connection." ;;
esac

"$ADB" -s "$SERIAL" shell "am start -a android.intent.action.VIEW -d 'ledgerly://setup?url=$URL&key=$KEY'" >/dev/null
echo "✓ Sent to the phone. Ledgerly should now show the sign-in screen."
