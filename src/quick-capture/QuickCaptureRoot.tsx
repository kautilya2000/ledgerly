import * as Haptics from 'expo-haptics';
import { Mic, RotateCcw, Undo2, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Money, Text } from '@/components/ui';
import { VoiceWaveform } from '@/components/voice/VoiceWaveform';
import { getJarvisLanguage } from '@/constants/jarvisLanguages';
import { confirmReply } from '@/domain/voiceReplies';
import { useVoiceCapture } from '@/hooks/useVoiceCapture';
import { toAppError } from '@/services/errors';
import { closeQuickCapture } from '@/services/homeShortcut';
import { logUtterance, prepareQuickLog, removeEntry, saveIntent, type QuickLogContext } from '@/services/quickLog';
import { say, stopSpeaking } from '@/services/speech';
import { radii, spacing, ThemeProvider, useTheme } from '@/theme';
import type { ParsedVoiceIntent, Transaction } from '@/types/domain';

/**
 * The home-screen mic (pinned shortcut / widget) opens this instead of the
 * app: a small Jarvis card over the home screen (QuickCaptureActivity, a
 * translucent Android activity). It listens, saves and closes itself. It
 * never shows balances or history, so it doesn't need the biometric unlock.
 */

type Phase = 'preparing' | 'listening' | 'thinking' | 'confirm' | 'saving' | 'saved' | 'error';

const AUTO_CLOSE_MS = 3500;

/**
 * Finish QuickCaptureActivity. Uses a direct broadcast to the activity:
 * BackHandler.exitApp() can reach MainActivity instead when the full app is
 * also open (seen on a vivo phone), leaving the card stuck on screen.
 */
function close() {
  stopSpeaking();
  void closeQuickCapture().then((sent) => {
    if (!sent) BackHandler.exitApp();
  });
}

function QuickCaptureSheet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('preparing');
  const [heard, setHeard] = useState('');
  const [translation, setTranslation] = useState<string | null>(null);
  const [intent, setIntent] = useState<ParsedVoiceIntent | null>(null);
  const [saved, setSaved] = useState<Transaction | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [needsApp, setNeedsApp] = useState(false);
  const ctxRef = useRef<QuickLogContext | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const holdOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };

  const fail = (text: string) => {
    setMessage(text);
    setPhase('error');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
  };

  const showSaved = useCallback((value: ParsedVoiceIntent, tx: Transaction, reply: string) => {
    setIntent(value);
    setSaved(tx);
    setPhase('saved');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    say(reply);
    closeTimer.current = setTimeout(close, AUTO_CLOSE_MS);
  }, []);

  const handleTranscript = useCallback(
    async (text: string) => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      setHeard(text);
      setMessage(null);
      setPhase('thinking');
      try {
        const outcome = await logUtterance(text, ctx);
        setTranslation(outcome.translation);
        if (outcome.status === 'failed') {
          fail(outcome.reply);
          say(outcome.reply);
        } else if (outcome.status === 'confirm') {
          setIntent(outcome.intent);
          setPhase('confirm');
          say(confirmReply(outcome.intent, ctx.currency));
        } else {
          showSaved(outcome.intent, outcome.tx, outcome.reply);
        }
      } catch (error) {
        fail(toAppError(error).message);
      }
    },
    [showSaved],
  );

  const capture = useVoiceCapture((text) => void handleTranscript(text));
  const captureRef = useRef(capture);
  captureRef.current = capture;

  const listen = useCallback(() => {
    holdOpen();
    stopSpeaking();
    setHeard('');
    setTranslation(null);
    setIntent(null);
    setSaved(null);
    setMessage(null);
    setPhase('listening');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    void captureRef.current.start({ locale: getJarvisLanguage(ctxRef.current?.language).speechLocale });
  }, []);

  useEffect(() => {
    let cancelled = false;
    prepareQuickLog()
      .then((ctx) => {
        if (cancelled) return;
        ctxRef.current = ctx;
        listen();
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setNeedsApp(true);
        fail(toAppError(error).message);
      });
    return () => {
      cancelled = true;
      holdOpen();
      captureRef.current.cancel();
      stopSpeaking();
    };
    // Run once when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (capture.status === 'error' && capture.error) fail(capture.error.message);
  }, [capture.status, capture.error]);

  // React Native delivers Back to JS first; close the card ourselves rather
  // than falling through to BackHandler.exitApp() (unreliable here, see close()).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, []);

  const confirmSave = async () => {
    const ctx = ctxRef.current;
    if (!ctx || !intent) return;
    setPhase('saving');
    try {
      const tx = await saveIntent(intent, heard, ctx);
      showSaved(intent, tx, `Saved.`);
    } catch (error) {
      fail(toAppError(error).message);
    }
  };

  const undo = async () => {
    holdOpen();
    if (!saved) return;
    try {
      await removeEntry(saved.id);
      say('Okay, removed it.');
      setTimeout(close, 900);
    } catch (error) {
      fail(toAppError(error).message);
    }
  };

  const openApp = () => {
    void Linking.openURL('ledgerly://').catch(() => undefined);
    close();
  };

  const title =
    phase === 'preparing'
      ? 'Getting ready…'
      : phase === 'listening'
        ? capture.status === 'starting'
          ? 'Getting ready…'
          : 'Listening…'
        : phase === 'thinking'
          ? 'Understanding…'
          : phase === 'confirm'
            ? 'Did I get that right?'
            : phase === 'saving'
              ? 'Saving…'
              : phase === 'saved'
                ? 'Logged'
                : 'Let’s try that again';

  const busy = phase === 'preparing' || phase === 'thinking' || phase === 'saving';
  const entry = saved ?? null;
  const shownIntent = intent;

  return (
    <View style={{ flex: 1 }}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(3, 6, 12, 0.45)' }]}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close Jarvis"
      />
      <Animated.View
        entering={FadeInDown.duration(220)}
        style={{
          position: 'absolute',
          left: spacing.lg,
          right: spacing.lg,
          bottom: insets.bottom + spacing.xl,
          backgroundColor: colors.backgroundElevated,
          borderRadius: radii.xl,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.xl,
          gap: spacing.lg,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Mic size={16} color={colors.accent} />
          <Text variant="caption" style={{ color: colors.accent, fontWeight: '700', letterSpacing: 1.2, flex: 1 }}>
            JARVIS
          </Text>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <X size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        <Text variant="h2" accessibilityLiveRegion="polite">
          {title}
        </Text>

        {phase === 'listening' ? (
          <View style={{ gap: spacing.md, alignItems: 'center' }}>
            <VoiceWaveform level={capture.level} active={capture.status === 'listening'} />
            <Text variant="callout" color={capture.transcript ? 'textPrimary' : 'textSecondary'} align="center">
              {capture.transcript || 'Say something like “$50 at Sam’s Club for fuel”'}
            </Text>
            <Button label="Done" variant="secondary" onPress={() => capture.finish()} fullWidth />
          </View>
        ) : null}

        {busy ? <ActivityIndicator color={colors.accent} /> : null}

        {heard && phase !== 'listening' ? (
          <Text variant="caption" color="textSecondary">
            “{heard}”{translation ? ` → “${translation}”` : ''}
          </Text>
        ) : null}

        {(phase === 'confirm' || phase === 'saved' || phase === 'saving') && shownIntent ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.lg,
              borderRadius: radii.lg,
              backgroundColor: shownIntent.type === 'credit' ? colors.creditSurface : colors.debitSurface,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {shownIntent.merchant || (shownIntent.type === 'credit' ? 'Income' : 'Expense')}
              </Text>
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {shownIntent.category}
              </Text>
            </View>
            <Money
              amount={entry?.amount ?? shownIntent.amount}
              currency={entry?.currency ?? ctxRef.current?.currency}
              type={shownIntent.type}
              size="title"
            />
          </View>
        ) : null}

        {phase === 'error' && message ? (
          <Text variant="callout" color="textSecondary">
            {message}
          </Text>
        ) : null}

        {phase === 'confirm' ? (
          <View style={{ gap: spacing.sm }}>
            <Button
              label={shownIntent?.type === 'credit' ? 'Save income' : 'Save expense'}
              onPress={() => void confirmSave()}
              fullWidth
            />
            <Button
              label="Try again"
              variant="ghost"
              icon={<RotateCcw size={16} color={colors.textPrimary} />}
              onPress={listen}
              fullWidth
            />
          </View>
        ) : null}

        {phase === 'saved' ? (
          <Button
            label="Undo"
            variant="ghost"
            icon={<Undo2 size={16} color={colors.textPrimary} />}
            onPress={() => void undo()}
            fullWidth
          />
        ) : null}

        {phase === 'error' ? (
          needsApp ? (
            <Button label="Open Ledgerly" onPress={openApp} fullWidth />
          ) : (
            <Button
              label="Try again"
              icon={<RotateCcw size={16} color={colors.textOnAccent} />}
              onPress={listen}
              fullWidth
            />
          )
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Root component for QuickCaptureActivity (registered as "QuickCapture" in index.ts). */
export function QuickCaptureRoot() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: 'transparent' }}>
      <SafeAreaProvider>
        <ThemeProvider paintWindow={false}>
          <QuickCaptureSheet />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
