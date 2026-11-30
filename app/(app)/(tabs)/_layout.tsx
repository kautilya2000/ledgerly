import { router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { GlassTabBar } from '@/components/navigation/GlassTabBar';
import { TourOverlay } from '@/components/tour/TourOverlay';
import { useLedgerSync } from '@/hooks/useLedgerScope';
import { useMonthlyStatements } from '@/hooks/useMonthlyStatements';
import { useWakeWord } from '@/hooks/useWakeWord';
import { useCarConversationSync } from '@/hooks/useCarConversationSync';
import { useWidgetSync } from '@/widget/useWidgetSync';
import { useCategoryStore } from '@/stores/categoryStore';
import { useTheme } from '@/theme';

const openJarvis = () => router.push('/jarvis');
const openQuickAdd = () => router.push({ pathname: '/transaction/editor', params: { type: 'debit' } });

export default function TabsLayout() {
  const { colors } = useTheme();
  useLedgerSync();
  const { listening } = useWakeWord();
  useMonthlyStatements();
  useWidgetSync();
  useCarConversationSync();

  useEffect(() => {
    void useCategoryStore
      .getState()
      .load()
      .catch(() => undefined);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
        tabBar={(props) => (
          // Tap the orb to talk to Jarvis; long-press for the manual quick-add form.
          <GlassTabBar {...props} onOrbPress={openJarvis} onOrbLongPress={openQuickAdd} orbListening={listening} />
        )}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="analytics" options={{ title: 'Analytics' }} />
        <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
      <TourOverlay />
    </View>
  );
}
