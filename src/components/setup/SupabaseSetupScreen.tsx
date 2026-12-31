import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { ClipboardPaste, Database, KeyRound, Link2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/auth/AuthScaffold';
import { Button, Card, InlineMessage, Text, TextField } from '@/components/ui';
import { env } from '@/lib/env';
import {
  isServiceRoleKey,
  looksLikeAnonKey,
  normalizeSupabaseUrl,
  parseSetupLink,
  saveDeviceConfig,
  verifySupabaseConfig,
  type SupabaseConfig,
} from '@/lib/supabaseConfig';
import { layout, spacing, useTheme } from '@/theme';

/**
 * First-launch connection screen for builds without Supabase values compiled
 * in. Paste the Project URL + anon key (or open a setup link a family member
 * shared); they're verified, then stored in the device keychain.
 */
export function SupabaseSetupScreen({ onConfigured }: { onConfigured: (config: SupabaseConfig) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromLink, setFromLink] = useState(false);
  const linkUrl = Linking.useLinkingURL();

  const connect = async (rawUrl: string, rawKey: string) => {
    setError(null);
    const normalized = normalizeSupabaseUrl(rawUrl);
    const anonKey = rawKey.trim();
    if (!normalized) return setError('Enter your Project URL, like https://abcd1234.supabase.co');
    if (isServiceRoleKey(anonKey)) return setError('That’s the secret service_role key. Never put it in an app: use the anon / publishable key instead.');
    if (!looksLikeAnonKey(anonKey)) return setError('That doesn’t look like an anon key. It starts with “eyJ” or “sb_publishable_”.');
    setBusy(true);
    try {
      const check = await verifySupabaseConfig(normalized, anonKey);
      if (!check.ok) return setError(check.message);
      await saveDeviceConfig({ url: normalized, anonKey });
      onConfigured({ url: normalized, anonKey, source: 'device' });
    } finally {
      setBusy(false);
    }
  };

  // Opened from a setup link: fill it in, but let the person check the address
  // and connect. Any website can open such a link, and the password typed next
  // goes to whatever project this connects to.
  useEffect(() => {
    if (!linkUrl || !/:\/\/setup\b/.test(linkUrl)) return;
    const parsed = parseSetupLink(linkUrl);
    if (parsed) {
      setUrl(parsed.url);
      setKey(parsed.anonKey);
      setError(null);
      setFromLink(true);
    } else {
      // A setup link arrived but its URL or key is missing, malformed, or a secret key.
      setError('This setup link isn’t valid. Ask for a new link, or enter the Project URL and anon key below.');
    }
  }, [linkUrl]);

  const pasteLink = async () => {
    const text = await Clipboard.getStringAsync();
    const parsed = parseSetupLink(text.trim());
    if (!parsed) return setError('The clipboard doesn’t contain a Ledgerly setup link.');
    setUrl(parsed.url);
    setKey(parsed.anonKey);
    await connect(parsed.url, parsed.anonKey);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: layout.screenPaddingX, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.huge, gap: spacing.xl }}
      >
        <BrandMark />
        <View style={{ gap: spacing.sm }}>
          <Text variant="h1" accessibilityRole="header">
            Connect {env.appName}
          </Text>
          <Text variant="body" color="textSecondary">
            Your data lives in your family’s own free Supabase project. Enter its details once. Everyone in the family uses the same project.
          </Text>
        </View>

        <Card>
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
              <Link2 size={18} color={colors.accent} />
              <Text variant="bodyStrong">Got a setup link from family?</Text>
            </View>
            <Text variant="caption" color="textSecondary">
              Tap the link they sent, or copy it and paste it here.
            </Text>
            <Button label="Paste setup link" variant="secondary" size="md" icon={<ClipboardPaste size={18} color={colors.textPrimary} />} onPress={() => void pasteLink()} />
          </View>
        </Card>

        <View style={{ gap: spacing.lg }}>
          <Text variant="overline" color="textSecondary">
            Or enter it yourself (Supabase → Project Settings → API)
          </Text>
          {error ? <InlineMessage tone="error" message={error} /> : null}
          {fromLink && !error ? (
            <InlineMessage
              tone="info"
              message="Filled in from the link you opened. If a family member sent it, tap Connect. If you don’t know where it came from, don’t continue."
            />
          ) : null}
          <TextField
            label="Project URL"
            value={url}
            onChangeText={setUrl}
            placeholder="https://abcd1234.supabase.co"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            leading={<Database size={18} color={colors.textTertiary} />}
          />
          <TextField
            label="anon / publishable key"
            value={key}
            onChangeText={setKey}
            placeholder="eyJhbGciOi… or sb_publishable_…"
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            leading={<KeyRound size={18} color={colors.textTertiary} />}
            hint="Public key, safe to store in the app. Never use the service_role / secret key."
          />
          <Button label="Connect" onPress={() => void connect(url, key)} loading={busy} disabled={!url.trim() || !key.trim()} fullWidth />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
