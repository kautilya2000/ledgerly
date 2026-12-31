import Constants from 'expo-constants';
import { router } from 'expo-router';
import {
  Check,
  AudioLines,
  Link2,
  Coins,
  Compass,
  Fingerprint,
  KeyRound,
  LogOut,
  Car,
  Mic,
  Palette,
  PencilLine,
  Plus,
  ScanFace,
  Smartphone,
  Ticket,
  Trash2,
  UsersRound,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Share, View } from 'react-native';

import { MemberStack } from '@/components/household/MemberStack';
import { Avatar, Card, InlineMessage, ListRow, Screen, SegmentedControl, Text } from '@/components/ui';
import { flagEmoji, getCountry } from '@/constants/countries';
import { getJarvisLanguage, JARVIS_LANGUAGES, type JarvisLanguageCode } from '@/constants/jarvisLanguages';
import {
  isCarJarvisAvailable,
  requestCarConnectPermission,
  startCarConversation,
  stopCarConversation,
} from '@/services/carJarvis';
import { canPinJarvisShortcut, pinJarvisShortcut } from '@/services/homeShortcut';
import { requestNotificationPermission } from '@/services/notifications';
import { toAppError } from '@/services/errors';
import { clearMyExpenses, undoClearExpenses, type ClearPeriod } from '@/services/transactions';
import { useLedgerStore } from '@/stores/ledgerStore';
import { format } from 'date-fns';
import type { DateRange } from '@/types/domain';
import { currentMonthRange, fromDateString } from '@/utils/date';
import { prepareTranslation } from '@/services/translate';
import { toast } from '@/stores/toastStore';
import { getCurrency } from '@/constants/currencies';
import { useTourStore } from '@/stores/tourStore';
import { env } from '@/lib/env';
import { currentSupabaseConfig } from '@/lib/supabase';
import { setupLink } from '@/lib/supabaseConfig';
import { linkedProviders, signOut } from '@/services/auth';
import { authenticate, getBiometricSupport, type BiometricSupport } from '@/services/biometrics';
import { formatInviteCode } from '@/services/households';
import { ensureSpeechPermissions, isSpeechRecognitionAvailable } from '@/services/speech';
import { RELOCK_OPTIONS, useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useActiveHousehold, useHouseholdStore } from '@/stores/householdStore';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';
import { spacing, useTheme, useThemeContext, type ThemePreference } from '@/theme';

function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="overline" color="textSecondary" style={{ marginBottom: spacing.sm, marginLeft: spacing.xs }}>
      {children}
    </Text>
  );
}

export default function ProfileScreen() {
  const { colors } = useTheme();
  const { preference, setPreference } = useThemeContext();
  const session = useSessionStore((s) => s.session);
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const households = useHouseholdStore((s) => s.households);
  const members = useHouseholdStore((s) => s.members);
  const householdError = useHouseholdStore((s) => s.error);
  const setActiveHousehold = useHouseholdStore((s) => s.setActiveHousehold);
  const active = useActiveHousehold();

  const biometricEnabled = useDeviceSettingsStore((s) => s.biometricLockEnabled);
  const setBiometricEnabled = useDeviceSettingsStore((s) => s.setBiometricLockEnabled);
  const relockAfter = useDeviceSettingsStore((s) => s.relockAfterSeconds);
  const setRelockAfter = useDeviceSettingsStore((s) => s.setRelockAfterSeconds);
  const [biometrics, setBiometrics] = useState<BiometricSupport | null>(null);
  const jarvisLanguage = useDeviceSettingsStore((s) => s.jarvisLanguage);
  const setJarvisLanguage = useDeviceSettingsStore((s) => s.setJarvisLanguage);
  const [preparingLanguage, setPreparingLanguage] = useState(false);
  const wakeWordEnabled = useDeviceSettingsStore((s) => s.wakeWordEnabled);
  const setWakeWordEnabled = useDeviceSettingsStore((s) => s.setWakeWordEnabled);

  const carEnabled = useDeviceSettingsStore((s) => s.carConversationEnabled);
  const setCarEnabled = useDeviceSettingsStore((s) => s.setCarConversationEnabled);

  const toggleCar = async (on: boolean) => {
    if (!on) {
      setCarEnabled(false);
      await stopCarConversation().catch(() => undefined);
      return;
    }
    if (!(await requestNotificationPermission())) {
      Alert.alert(
        'Notifications needed',
        'Allow notifications for Ledgerly so Jarvis can talk to you in Android Auto.',
      );
      return;
    }
    const seesCar = await requestCarConnectPermission().catch(() => false);
    setCarEnabled(true);
    await startCarConversation().catch(() => undefined);
    toast.show({
      durationMs: 9000,
      message: seesCar
        ? 'Jarvis is ready for Android Auto. When your phone connects to the car, Jarvis sends a message: tap it (or say “reply”) and speak an expense. First time only: in Android Auto settings, tap Version 10 times, then ⋮ → Developer settings → Unknown sources.'
        : 'Jarvis is ready, but without “Nearby devices” it can’t tell when you’re in the car. Open Ledgerly on your phone once after connecting, and Jarvis will show up in Android Auto.',
    });
  };

  const [canPinShortcut, setCanPinShortcut] = useState(false);
  useEffect(() => {
    void canPinJarvisShortcut().then(setCanPinShortcut);
  }, []);

  const addJarvisToHomeScreen = async () => {
    try {
      const requested = await pinJarvisShortcut();
      if (!requested) {
        toast.error('Your home screen app doesn’t support adding shortcuts.');
        return;
      }
      toast.show({
        durationMs: 9000,
        message:
          'Confirm “Add” to place the Jarvis mic on your home screen. If nothing appears, allow “Home screen shortcuts” for Ledgerly in Settings → Apps → Ledgerly → Permissions, then try again.',
      });
    } catch {
      toast.error('Couldn’t add the shortcut. Try again.');
    }
  };

  useEffect(() => {
    getBiometricSupport()
      .then(setBiometrics)
      .catch(() => undefined);
  }, []);

  const name = displayNameOf(profile, user);
  const providers = linkedProviders(session);
  const hasPassword = providers.includes('email');
  const currency = getCurrency(profile?.currency);
  const country = getCountry(profile?.country);
  const BiometricIcon = biometrics?.kind === 'face' ? ScanFace : Fingerprint;

  const toggleBiometrics = async (next: boolean) => {
    if (!next) {
      // Someone holding the unlocked phone shouldn't be able to switch the lock off.
      if (biometrics?.available && !(await authenticate(`Turn off ${biometrics.label} lock`))) return;
      setBiometricEnabled(false);
      return;
    }
    if (!biometrics?.available) {
      Alert.alert(
        `${biometrics?.label ?? 'Biometrics'} not set up`,
        `Set up ${biometrics?.label ?? 'Face ID or fingerprint'} in your device settings first, then turn on the app lock.`,
      );
      return;
    }
    // Confirm it works before relying on it, so nobody locks themselves out.
    const ok = await authenticate(`Turn on ${biometrics.label} lock`);
    if (ok) setBiometricEnabled(true);
  };

  const toggleWakeWord = async (next: boolean) => {
    if (!next) {
      setWakeWordEnabled(false);
      return;
    }
    if (!isSpeechRecognitionAvailable()) {
      Alert.alert('Not available', 'Speech recognition isn’t available on this device.');
      return;
    }
    if (await ensureSpeechPermissions()) setWakeWordEnabled(true);
    else
      Alert.alert('Permission needed', 'Allow microphone and speech recognition in Settings to use hands-free Jarvis.');
  };

  const changeJarvisLanguage = async (code: JarvisLanguageCode) => {
    setJarvisLanguage(code);
    const lang = JARVIS_LANGUAGES.find((l) => l.code === code);
    if (!lang?.translateFrom || Platform.OS === 'web') return;
    // Fetch the on-device translation model now so the first command is instant.
    setPreparingLanguage(true);
    toast.show({
      message: `Downloading the ${lang.englishName} language pack (one time)…`,
    });
    const ok = await prepareTranslation(lang.translateFrom);
    setPreparingLanguage(false);
    if (ok) toast.success(`${lang.englishName} is ready. Jarvis will listen in ${lang.englishName}.`);
    else
      toast.error(
        `Couldn’t download the ${lang.englishName} pack. It will retry on your first command (needs internet).`,
      );
  };

  // --- Clear expenses ---------------------------------------------------------
  const [clearing, setClearing] = useState(false);
  // `month` is fixed when the dialog opens, so what's cleared is always the month it named.
  const monthName = (month: DateRange) => format(fromDateString(month.start), 'MMMM');

  const runClear = async (period: ClearPeriod, month: DateRange) => {
    const userId = user?.id;
    if (!userId || clearing) return;
    setClearing(true);
    try {
      const { count, batch } = await clearMyExpenses(userId, period, period === 'month' ? month : null);
      useLedgerStore.getState().invalidate();
      if (count === 0) {
        toast.show({ message: period === 'month' ? `Nothing to clear in ${monthName(month)}.` : 'Nothing to clear.' });
        return;
      }
      toast.show({
        message: `Cleared ${count} ${count === 1 ? 'entry' : 'entries'}.`,
        durationMs: 10000,
        action: {
          label: 'Undo',
          onPress: () => {
            undoClearExpenses(userId, batch)
              .then(() => {
                useLedgerStore.getState().invalidate();
                toast.success('Entries restored.');
              })
              .catch((e: unknown) => toast.error(toAppError(e).message));
          },
        },
      });
    } catch (e) {
      Alert.alert('Couldn’t clear expenses', toAppError(e).message);
    } finally {
      setClearing(false);
    }
  };

  const NOT_AFFECTED =
    'Your family members’ entries and statements you’ve already downloaded aren’t affected. You can undo right after.';

  const confirmClear = (period: ClearPeriod, month: DateRange) => {
    if (period === 'month') {
      Alert.alert(
        `Clear ${monthName(month)}’s expenses?`,
        `Every expense and income entry you logged in ${monthName(month)} will be removed, including ones shared with your family (they’ll disappear from the family view too). ${NOT_AFFECTED}`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Clear expenses', style: 'destructive', onPress: () => void runClear('month', month) },
        ],
      );
      return;
    }
    Alert.alert(
      'Clear everything you’ve logged?',
      `Every expense and income entry you’ve ever logged will be removed, including ones shared with your family (they’ll disappear from the family view too). ${NOT_AFFECTED}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Are you sure?', 'This clears all of your expenses and income, not just this month’s.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear everything', style: 'destructive', onPress: () => void runClear('all', month) },
            ]),
        },
      ],
    );
  };

  const chooseClear = () => {
    const month = currentMonthRange();
    Alert.alert('Clear expenses', 'Clear your expenses and income for which period?', [
      // Android lays out three buttons as neutral / negative / positive, so the
      // likely choice goes last.
      { text: 'Cancel', style: 'cancel' },
      { text: 'All time', style: 'destructive', onPress: () => confirmClear('all', month) },
      { text: `This month (${monthName(month)})`, onPress: () => confirmClear('month', month) },
    ]);
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out?', `You’ll need to sign in again to use ${env.appName} on this device.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => void signOut().catch(() => undefined),
      },
    ]);
  };

  return (
    <Screen>
      <View style={{ gap: spacing.xxl }}>
        <Text variant="h1" accessibilityRole="header">
          Profile
        </Text>

        {/* Account */}
        <Pressable
          onPress={() => router.push('/account/edit')}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
          <Card>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.lg,
              }}
            >
              <Avatar name={name} uri={profile?.avatar_url} size={60} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h3" numberOfLines={1}>
                  {name}
                </Text>
                <Text variant="caption" color="textSecondary" numberOfLines={1}>
                  {user?.email}
                </Text>
                <Text variant="caption" color="textTertiary">
                  Signed in with{' '}
                  {providers.map((p) => (p === 'google' ? 'Google' : p === 'email' ? 'Email' : p)).join(' + ') ||
                    'Email'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <PencilLine size={14} color={colors.accent} />
                <Text variant="caption" style={{ color: colors.accent, fontWeight: '600' }}>
                  Edit
                </Text>
              </View>
            </View>
          </Card>
        </Pressable>

        {/* Family */}
        <View>
          <SectionTitle>Family</SectionTitle>
          {householdError ? <InlineMessage tone="error" message={householdError} /> : null}
          <Card padding="none">
            {active ? (
              <ListRow
                title={active.name}
                subtitle={`${active.myRole[0]!.toUpperCase()}${active.myRole.slice(1)} · Invite code ${formatInviteCode(active.invite_code)}`}
                icon={<UsersRound size={18} color={colors.accent} />}
                trailing={<MemberStack members={members} size={24} max={3} />}
                onPress={() => router.push('/household/manage')}
              />
            ) : (
              <ListRow
                title="No household yet"
                subtitle="Share spending and monthly statements with family."
                icon={<UsersRound size={18} color={colors.accent} />}
              />
            )}
            {households.length > 1
              ? households
                  .filter((h) => h.id !== active?.id)
                  .map((h) => (
                    <ListRow
                      key={h.id}
                      title={`Switch to ${h.name}`}
                      subtitle={`${h.memberCount} ${h.memberCount === 1 ? 'member' : 'members'}`}
                      icon={<Check size={18} color={colors.textTertiary} />}
                      iconBackground={colors.surfaceMuted}
                      onPress={() =>
                        void setActiveHousehold(h.id).catch((e: Error) => Alert.alert('Couldn’t switch', e.message))
                      }
                    />
                  ))
              : null}
            <ListRow
              title="Create household"
              icon={<Plus size={18} color={colors.credit} />}
              iconBackground={colors.creditSurface}
              onPress={() => router.push('/household/create')}
            />
            <ListRow
              title="Join with invite code"
              icon={<Ticket size={18} color={colors.accentSecondary} />}
              iconBackground={colors.surfaceMuted}
              onPress={() => router.push('/household/join')}
              isLast
            />
          </Card>
        </View>

        {/* Voice */}
        <View>
          <SectionTitle>Jarvis voice assistant</SectionTitle>
          <Card padding="none">
            <View
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.divider,
              }}
            >
              <Text variant="callout">Jarvis language</Text>
              <Text variant="caption" color="textSecondary">
                {jarvisLanguage === 'en'
                  ? 'Jarvis listens in English.'
                  : preparingLanguage
                    ? 'Downloading the language pack…'
                    : `Speak in ${getJarvisLanguage(jarvisLanguage).englishName}. Commands are translated to English on your phone, and Jarvis confirms before saving.`}
              </Text>
              <SegmentedControl<JarvisLanguageCode>
                accessibilityLabel="Jarvis language"
                value={jarvisLanguage}
                onChange={(code) => void changeJarvisLanguage(code)}
                segments={JARVIS_LANGUAGES.map((l) => ({
                  value: l.code,
                  label: l.label,
                }))}
              />
            </View>
            <ListRow
              title="Hands-free “Hey Jarvis”"
              subtitle="Listens for the wake phrase while the app is open on a main tab. Your speech is transcribed by the phone’s recognizer; audio isn’t recorded or stored."
              icon={<AudioLines size={18} color={colors.accent} />}
              switchValue={wakeWordEnabled}
              onSwitchChange={(v) => void toggleWakeWord(v)}
            />
            {isCarJarvisAvailable ? (
              <ListRow
                title="Log from Android Auto"
                subtitle="When your phone connects to Android Auto, Jarvis sends you a message. Reply by voice to log an expense, even while driving; Jarvis reads back what it saved. The message is removed after the drive."
                icon={<Car size={18} color={colors.accent} />}
                switchValue={carEnabled}
                onSwitchChange={(v) => void toggleCar(v)}
              />
            ) : null}
            {canPinShortcut ? (
              <ListRow
                title="Add Jarvis mic to home screen"
                subtitle="A one-tap mic the size of an app icon. Tap it to log by voice."
                icon={<Mic size={18} color={colors.accent} />}
                onPress={() => void addJarvisToHomeScreen()}
              />
            ) : null}
            <ListRow
              title={Platform.OS === 'ios' ? 'Use with Siri' : 'Use from your home screen'}
              subtitle={
                Platform.OS === 'ios'
                  ? `Say “Hey Siri, log an expense in ${env.appName}” or “Hey Siri, add income in ${env.appName}”. They also appear in the Shortcuts app.`
                  : `Long-press the ${env.appName} icon for “Log by voice” and “Add expense” shortcuts, or say “Hey Google, open ${env.appName}”.`
              }
              icon={<Smartphone size={18} color={colors.accent} />}
              isLast
            />
          </Card>
        </View>

        {/* Security */}
        <View>
          <SectionTitle>Security</SectionTitle>
          <Card padding="none">
            <ListRow
              title={`${biometrics?.label ?? 'Biometric'} lock`}
              subtitle={
                biometrics?.notEnrolled
                  ? `Set up ${biometrics.label} in device settings to use this.`
                  : 'Require authentication to open the app.'
              }
              icon={<BiometricIcon size={18} color={colors.accent} />}
              switchValue={biometricEnabled}
              onSwitchChange={(v) => void toggleBiometrics(v)}
              disabled={biometrics !== null && !biometrics.available && !biometricEnabled}
              isLast={!biometricEnabled && !hasPassword}
            />
            {biometricEnabled ? (
              <View
                style={{
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  gap: spacing.sm,
                  borderBottomWidth: hasPassword ? 1 : 0,
                  borderBottomColor: colors.divider,
                }}
              >
                <Text variant="caption" color="textSecondary">
                  Lock again after leaving the app
                </Text>
                <SegmentedControl<string>
                  accessibilityLabel="Re-lock delay"
                  value={String(relockAfter)}
                  onChange={(v) => setRelockAfter(Number(v))}
                  segments={RELOCK_OPTIONS.map((o) => ({
                    value: String(o.seconds),
                    label: o.seconds === 0 ? 'Now' : `${o.seconds / 60}m`,
                  }))}
                />
              </View>
            ) : null}
            {hasPassword ? (
              <ListRow
                title="Change password"
                icon={<KeyRound size={18} color={colors.accent} />}
                onPress={() => router.push('/account/password')}
                isLast
              />
            ) : null}
          </Card>
        </View>

        {/* Preferences */}
        <View>
          <SectionTitle>Preferences</SectionTitle>
          <Card padding="none">
            <ListRow
              title="Edit profile"
              subtitle="Name and profile photo"
              icon={<PencilLine size={18} color={colors.accent} />}
              onPress={() => router.push('/account/edit')}
            />
            <ListRow
              title="Country & currency"
              subtitle={country ? `${flagEmoji(country.code)} ${country.name}` : 'Not set'}
              value={`${currency.code} ${currency.symbol !== currency.code ? currency.symbol : ''}`.trim()}
              icon={<Coins size={18} color={colors.accent} />}
              onPress={() => router.push('/settings/country')}
            />
            <ListRow
              title="Replay guided tour"
              icon={<Compass size={18} color={colors.accent} />}
              onPress={() => {
                useTourStore.getState().requestStart();
                router.navigate('/');
              }}
            />
            <View
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.sm,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                }}
              >
                <Palette size={18} color={colors.textSecondary} />
                <Text variant="callout">Appearance</Text>
              </View>
              <SegmentedControl<ThemePreference>
                accessibilityLabel="Appearance"
                value={preference}
                onChange={setPreference}
                segments={[
                  { value: 'dark', label: 'Dark' },
                  { value: 'light', label: 'Light' },
                  { value: 'system', label: 'System' },
                ]}
              />
            </View>
          </Card>
        </View>

        {/* App connection */}
        <Card padding="none">
          <ListRow
            title="Share app setup link"
            subtitle="Family members tap it after installing to connect to the same database."
            icon={<Link2 size={18} color={colors.accent} />}
            onPress={() => {
              const config = currentSupabaseConfig();
              if (!config) return;
              void Share.share({
                message: `Connect ${env.appName} to our family database (tap after installing the app):\n${setupLink(config)}`,
              }).catch(() => undefined);
            }}
            isLast
          />
        </Card>

        {__DEV__ ? (
          <Card padding="none">
            <ListRow title="Design system preview" onPress={() => router.push('/design-system')} isLast />
          </Card>
        ) : null}

        {/* Your data */}
        <View>
          <SectionTitle>Your data</SectionTitle>
          <Card padding="none">
            <ListRow
              title="Clear expenses"
              subtitle={
                clearing
                  ? 'Clearing…'
                  : 'Remove the expenses and income you logged, this month or all time. You can undo right after.'
              }
              icon={<Trash2 size={18} color={colors.danger} />}
              iconBackground={colors.debitSurface}
              destructive
              disabled={clearing}
              onPress={chooseClear}
              isLast
            />
          </Card>
        </View>

        <Card padding="none">
          <ListRow
            title="Sign out"
            icon={<LogOut size={18} color={colors.danger} />}
            iconBackground={colors.debitSurface}
            destructive
            onPress={confirmSignOut}
            isLast
          />
        </Card>

        <Text variant="caption" color="textTertiary" align="center">
          {env.appName} {Constants.expoConfig?.version ?? ''}
        </Text>
      </View>
    </Screen>
  );
}
