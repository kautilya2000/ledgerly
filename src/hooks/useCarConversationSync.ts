import { useEffect } from 'react';

import { ensureCarConversation } from '@/services/carJarvis';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';

/**
 * While "Log from Android Auto" is on, keep the Jarvis conversation posted
 * (it can be swiped away). Mount once in the tabs layout.
 */
export function useCarConversationSync() {
  const enabled = useDeviceSettingsStore((s) => s.carConversationEnabled);
  const hydrated = useDeviceSettingsStore((s) => s.hydrated);
  useEffect(() => {
    if (hydrated && enabled) void ensureCarConversation().catch(() => undefined);
  }, [enabled, hydrated]);
}
