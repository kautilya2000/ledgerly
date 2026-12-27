import { useEffect } from 'react';
import { AppState } from 'react-native';

import { ensureCarConversation, requestCarConnectPermissionOnce } from '@/services/carJarvis';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';

/**
 * While "Log from Android Auto" is on: each time Ledgerly opens or comes back
 * to the front, keep Jarvis in the car if a drive is on and take its
 * notification off the phone otherwise. Also makes sure Ledgerly may notice
 * the car connecting. Mount once in the tabs layout.
 */
export function useCarConversationSync() {
  const enabled = useDeviceSettingsStore((s) => s.carConversationEnabled);
  const hydrated = useDeviceSettingsStore((s) => s.hydrated);
  useEffect(() => {
    if (!hydrated || !enabled) return;
    void ensureCarConversation().catch(() => undefined);
    void requestCarConnectPermissionOnce().catch(() => undefined);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void ensureCarConversation().catch(() => undefined);
    });
    return () => sub.remove();
  }, [enabled, hydrated]);
}
