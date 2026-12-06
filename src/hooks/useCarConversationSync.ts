import { useEffect } from 'react';

import { ensureCarConversation, requestCarConnectPermissionOnce } from '@/services/carJarvis';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';

/**
 * While "Log from Android Auto" is on, keep the Jarvis conversation posted
 * (it can be swiped away) and make sure Ledgerly may notice the car
 * connecting. Mount once in the tabs layout.
 */
export function useCarConversationSync() {
  const enabled = useDeviceSettingsStore((s) => s.carConversationEnabled);
  const hydrated = useDeviceSettingsStore((s) => s.hydrated);
  useEffect(() => {
    if (!hydrated || !enabled) return;
    void ensureCarConversation().catch(() => undefined);
    void requestCarConnectPermissionOnce().catch(() => undefined);
  }, [enabled, hydrated]);
}
