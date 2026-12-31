import { BlurView } from 'expo-blur';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Keyboard, Languages, Mic, PencilLine, RotateCcw, Send, Sparkles, Undo2, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryIconEngine } from '@/components/category/CategoryIconEngine';
import { completeAppIntent } from '@/components/voice/AppIntentHandler';
import { VoiceWaveform } from '@/components/voice/VoiceWaveform';
import { Button, InlineMessage, Money, Text, TextField } from '@/components/ui';
import { VOICE_AUTO_SAVE_CONFIDENCE } from '@/constants/config';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { getJarvisLanguage, JARVIS_LANGUAGES } from '@/constants/jarvisLanguages';
import { categorySlugFromLabel } from '@/domain/categoryEngine';
import { clearHandedOver, handedOverPhrase } from '@/domain/spokenCommand';
import { draftFromIntent } from '@/domain/voiceDraft';
import { confirmReply, loggedReply, NO_AMOUNT_REPLY, NOT_HEARD_REPLY } from '@/domain/voiceReplies';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useVoiceCapture } from '@/hooks/useVoiceCapture';
import { toAppError } from '@/services/errors';
import { parseUtterance, type ParseSource } from '@/services/intentParser';
import { isTranslationReady } from '@/services/translate';
import { detectIndicLanguage } from '@/domain/indic';
import { say, stopSpeaking } from '@/services/speech';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useActiveHousehold } from '@/stores/householdStore';
import { useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import { radii, spacing, useTheme } from '@/theme';
import type { ParsedVoiceIntent, Transaction } from '@/types/domain';
import { formatRelativeDay } from '@/utils/date';

type Phase = 'listening' | 'typing' | 'thinking' | 'confirm' | 'saving' | 'saved' | 'error';

const EXAMPLES = [
  '“$50 at Sam’s Club for fuel”',
  '“Salary credited $4,500 from Acme Corp”',
  '“Spent 20 bucks on lunch yesterday”',
];
const AUTO_CLOSE_MS = 4500;

/**
 * "Hey Jarvis" voice sheet. Listens, transcribes live, parses the command
 * (free LLM → offline fallback), saves it when confident, and confirms out loud.
 * Params: `utterance` skips listening (Siri, wake word, deep links);
 * `invocationId` makes a replayed Siri request idempotent. Neither is trusted
 * without a valid `handoverId`, as in a link: see domain/spokenCommand.ts.
 */
export default function JarvisScreen() {
  const { colors, isDark, blurTint } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ utterance?: string; handoverId?: string; invocationId?: string }>();
  /** The phrase was spoken to this app, not put in a link by a website or another app. */
  const [ownCommand] = useState(() => handedOverPhrase(params.handoverId));
  const invocationId = ownCommand ? params.invocationId : undefined;
  const { isFamily } = useLedgerScope();
  // Voice entries use the speaker's own currency (from their country).
  const currency = useSessionStore((s) => s.profile?.currency ?? DEFAULT_CURRENCY);
  const household = useActiveHousehold();
  const saveTransaction = useLedgerStore((s) => s.save);
  const removeTransaction = useLedgerStore((s) => s.remove);

  const [phase, setPhase] = useState<Phase>(params.utterance ? 'thinking' : 'listening');
  const [heard, setHeard] = useState(params.utterance ?? '');
  const [intent, setIntent] = useState<ParsedVoiceIntent | null>(null);
  const [source, setSource] = useState<ParseSource>('offline');
  const [saved, setSaved] = useState<Transaction | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [translation, setTranslation] = useState<string | null>(null);
  /** Shown under "Understanding…" during the one-time language-pack download. */
  const [thinkingNote, setThinkingNote] = useState<string | null>(null);
  const languageCode = useDeviceSettingsStore((s) => s.jarvisLanguage);
  const setLanguageCode = useDeviceSettingsStore((s) => s.setJarvisLanguage);
  const language = getJarvisLanguage(languageCode);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clientRef = useRef(invocationId ?? Crypto.randomUUID());
  const share = isFamily && Boolean(household);

  const close = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  const holdOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };

  const save = useCallback(
    async (value: ParsedVoiceIntent, transcript: string) => {
      setPhase('saving');
      try {
        const tx = await saveTransaction(draftFromIntent(value, transcript, share, clientRef.current), {
          household: household ? { id: household.id, currency: household.currency } : null,
          currency,
        });
        setSaved(tx);
        setPhase('saved');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        say(loggedReply(value, tx.currency));
        closeTimer.current = setTimeout(close, AUTO_CLOSE_MS);
      } catch (e) {
        setMessage(toAppError(e).message);
        setPhase('error');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      }
    },
    [saveTransaction, share, household, currency, close],
  );

  const handleTranscript = useCallback(
    async (text: string, mayAutoSave = true) => {
      setHeard(text);
      setMessage(null);
      setPhase('thinking');
      setTranslation(null);
      const script = detectIndicLanguage(text);
      setThinkingNote(
        script && !(await isTranslationReady(script))
          ? `Downloading the ${getJarvisLanguage(script).englishName} language pack (one time, about 30 MB)… this can take a minute.`
          : null,
      );
      const result = await parseUtterance(text, { currency, language: language.code });
      setThinkingNote(null);
      setSource(result.source);
      setTranslation(result.translation ?? null);
      if (!result.ok) {
        setIntent(null);
        const reply =
          result.reason === 'translate-failed'
            ? result.message
            : result.reason === 'empty'
              ? NOT_HEARD_REPLY
              : NO_AMOUNT_REPLY;
        setMessage(reply);
        setPhase('error');
        say(result.reason === 'translate-failed' ? 'Sorry, I couldn’t translate that.' : reply);
        return;
      }
      setIntent(result.intent);
      if (mayAutoSave && result.intent.confidence >= VOICE_AUTO_SAVE_CONFIDENCE) {
        await save(result.intent, text);
      } else {
        setPhase('confirm');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        say(confirmReply(result.intent, currency));
      }
    },
    [currency, save, language.code],
  );

  const capture = useVoiceCapture((text) => void handleTranscript(text));

  // Start listening (or parse the provided utterance) when the sheet opens.
  useEffect(() => {
    clearHandedOver();
    const phrase = ownCommand ?? params.utterance;
    if (phrase) void handleTranscript(phrase, ownCommand !== null);
    else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      void capture.start({ locale: language.speechLocale });
    }
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      stopSpeaking();
      // Saved (idempotently) or dismissed: either way the Siri request is handled.
      completeAppIntent(invocationId);
    };
    // Run once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (capture.status === 'error' && capture.error) {
      setMessage(capture.error.message);
      setPhase('error');
    }
  }, [capture.status, capture.error]);

  const listenAgain = () => {
    holdOpen();
    stopSpeaking();
    clientRef.current = Crypto.randomUUID();
    setIntent(null);
    setSaved(null);
    setHeard('');
    setMessage(null);
    setPhase('listening');
    void capture.start({ locale: language.speechLocale });
  };

  const typeInstead = () => {
    holdOpen();
    capture.cancel();
    stopSpeaking();
    setPhase('typing');
  };

  const openEditor = () => {
    holdOpen();
    capture.cancel();
    stopSpeaking();
    if (saved) {
      router.replace({ pathname: '/transaction/editor', params: { id: saved.id } });
      return;
    }
    router.replace({
      pathname: '/transaction/editor',
      params: {
        type: intent?.type ?? 'debit',
        amount: intent?.amount ? String(intent.amount) : undefined,
        merchant: intent?.merchant ?? undefined,
        category: intent?.category,
        date: intent?.date,
        via: 'voice',
        transcript: heard || undefined,
        confidence: intent ? String(intent.confidence) : undefined,
      },
    });
  };

  const undo = () => {
    holdOpen();
    stopSpeaking();
    if (!saved) return;
    removeTransaction(saved.id)
      .then(() => {
        say('Okay, removed it.');
        close();
      })
      .catch((e: unknown) => setMessage(toAppError(e).message));
  };

  const listening = phase === 'listening' && (capture.status === 'listening' || capture.status === 'starting');
  const title =
    phase === 'listening'
      ? capture.status === 'starting'
        ? 'Getting ready…'
        : 'Listening…'
      : phase === 'typing'
        ? 'Type a command'
        : phase === 'thinking'
          ? 'Understanding…'
          : phase === 'confirm'
            ? 'Did I get that right?'
            : phase === 'saving'
              ? 'Saving…'
              : phase === 'saved'
                ? 'Logged'
                : 'Let’s try that again';

  return (
    <View style={{ flex: 1 }}>
      <BlurView intensity={isDark ? 50 : 35} tint={blurTint} style={StyleSheet.absoluteFill} />
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close Jarvis"
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end' }}
        pointerEvents="box-none"
      >
        <Animated.View
          entering={FadeInDown.springify().damping(20)}
          accessibilityViewIsModal
          style={{
            margin: spacing.md,
            marginBottom: insets.bottom + spacing.md,
            borderRadius: radii.xl,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: colors.borderStrong,
          }}
        >
          <BlurView intensity={70} tint={blurTint} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surfaceGlass }]} />
          <View style={{ padding: spacing.xl, gap: spacing.lg }}>
            {/* Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Sparkles size={18} color={colors.accent} />
              <Text variant="overline" color="accent" style={{ flex: 1 }}>
                Jarvis
              </Text>
              <Pressable
                onPress={() => {
                  const next =
                    JARVIS_LANGUAGES[
                      (JARVIS_LANGUAGES.findIndex((l) => l.code === language.code) + 1) % JARVIS_LANGUAGES.length
                    ]!;
                  setLanguageCode(next.code);
                  if (phase === 'listening' || phase === 'error') {
                    capture.cancel();
                    setHeard('');
                    setMessage(null);
                    setPhase('listening');
                    void capture.start({ locale: next.speechLocale });
                  }
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Language: ${language.englishName}. Tap to switch.`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 4,
                  borderRadius: radii.pill,
                  backgroundColor: colors.accentMuted,
                  marginRight: spacing.sm,
                }}
              >
                <Languages size={14} color={colors.accent} />
                <Text variant="caption" color="accent" style={{ fontWeight: '600' }}>
                  {language.label}
                </Text>
              </Pressable>
              <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text variant="h2" accessibilityLiveRegion="polite">
              {title}
            </Text>

            {(phase === 'listening' || phase === 'thinking') && (
              <View style={{ gap: spacing.md }}>
                <VoiceWaveform level={capture.level} active={listening} />
                <Text
                  variant="body"
                  color={capture.transcript || heard ? 'textPrimary' : 'textTertiary'}
                  style={{ minHeight: 44 }}
                  accessibilityLiveRegion="polite"
                >
                  {capture.transcript ||
                    heard ||
                    (phase === 'listening'
                      ? `Try ${language.code === 'en' ? EXAMPLES[Math.floor(Date.now() / 4000) % EXAMPLES.length] : language.example}`
                      : '')}
                </Text>
                {phase === 'thinking' ? (
                  <View style={{ gap: spacing.sm, alignItems: 'center' }}>
                    <ActivityIndicator color={colors.accent} />
                    {thinkingNote ? (
                      <Text variant="caption" color="textSecondary" align="center">
                        {thinkingNote}
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: spacing.md }}>
                    <Button
                      label="Type instead"
                      variant="secondary"
                      size="md"
                      icon={<Keyboard size={18} color={colors.textPrimary} />}
                      onPress={typeInstead}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Done"
                      size="md"
                      onPress={capture.finish}
                      disabled={!capture.transcript}
                      style={{ flex: 1 }}
                    />
                  </View>
                )}
              </View>
            )}

            {phase === 'typing' && (
              <View style={{ gap: spacing.md }}>
                <TextField
                  label="Command"
                  value={typed}
                  onChangeText={setTyped}
                  placeholder="$50 at Sam's Club for fuel"
                  autoFocus
                  returnKeyType="send"
                  onSubmitEditing={() => typed.trim() && void handleTranscript(typed.trim())}
                />
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Button
                    label="Speak"
                    variant="secondary"
                    size="md"
                    icon={<Mic size={18} color={colors.textPrimary} />}
                    onPress={listenAgain}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Send"
                    size="md"
                    icon={<Send size={18} color={colors.textOnAccent} />}
                    disabled={!typed.trim()}
                    onPress={() => void handleTranscript(typed.trim())}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            )}

            {(phase === 'confirm' || phase === 'saving' || phase === 'saved') && intent ? (
              <Animated.View
                entering={FadeIn.duration(180)}
                exiting={FadeOut.duration(120)}
                style={{ gap: spacing.lg }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.lg,
                    borderRadius: radii.lg,
                    backgroundColor: intent.type === 'credit' ? colors.creditSurface : colors.debitSurface,
                  }}
                >
                  <CategoryIconEngine
                    type={intent.type}
                    categorySlug={categorySlugFromLabel(intent.type, intent.category)}
                    merchant={intent.merchant}
                    size={48}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {intent.merchant ?? intent.category}
                    </Text>
                    <Text variant="caption" color="textSecondary">
                      {intent.category} · {formatRelativeDay(intent.date)}
                      {share && household ? ` · ${household.name}` : ''}
                    </Text>
                  </View>
                  <Money
                    amount={intent.amount}
                    currency={saved?.currency ?? currency}
                    type={intent.type}
                    size="title"
                  />
                </View>
                {heard ? (
                  <Text variant="caption" color="textTertiary" numberOfLines={3}>
                    “{heard}”{translation ? ` → “${translation}”` : ''} ·{' '}
                    {source === 'llm' ? 'AI parsed' : translation ? 'translated on device' : 'parsed on device'}
                  </Text>
                ) : null}

                {phase === 'confirm' ? (
                  <View style={{ gap: spacing.md }}>
                    <Button
                      label={intent.type === 'credit' ? 'Save income' : 'Save expense'}
                      variant={intent.type === 'credit' ? 'credit' : 'debit'}
                      onPress={() => void save(intent, heard)}
                      fullWidth
                    />
                    <View style={{ flexDirection: 'row', gap: spacing.md }}>
                      <Button
                        label="Edit"
                        variant="secondary"
                        size="md"
                        icon={<PencilLine size={18} color={colors.textPrimary} />}
                        onPress={openEditor}
                        style={{ flex: 1 }}
                      />
                      <Button
                        label="Retry"
                        variant="secondary"
                        size="md"
                        icon={<RotateCcw size={18} color={colors.textPrimary} />}
                        onPress={listenAgain}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                ) : phase === 'saving' ? (
                  <ActivityIndicator color={colors.accent} />
                ) : (
                  <View style={{ flexDirection: 'row', gap: spacing.md }}>
                    <Button
                      label="Undo"
                      variant="secondary"
                      size="md"
                      icon={<Undo2 size={18} color={colors.textPrimary} />}
                      onPress={undo}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Edit"
                      variant="secondary"
                      size="md"
                      icon={<PencilLine size={18} color={colors.textPrimary} />}
                      onPress={openEditor}
                      style={{ flex: 1 }}
                    />
                    <Button label="Done" size="md" onPress={close} style={{ flex: 1 }} />
                  </View>
                )}
              </Animated.View>
            ) : null}

            {phase === 'error' && (
              <View style={{ gap: spacing.md }}>
                {message ? <InlineMessage tone="error" message={message} /> : null}
                {heard ? (
                  <Text variant="caption" color="textTertiary">
                    Heard: “{heard}”{translation ? ` → “${translation}”` : ''}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Button
                    label="Try again"
                    size="md"
                    icon={<Mic size={18} color={colors.textOnAccent} />}
                    onPress={listenAgain}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Type it"
                    variant="secondary"
                    size="md"
                    icon={<Keyboard size={18} color={colors.textPrimary} />}
                    onPress={typeInstead}
                    style={{ flex: 1 }}
                  />
                </View>
                <Button label="Use the form instead" variant="ghost" onPress={openEditor} />
              </View>
            )}
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}
