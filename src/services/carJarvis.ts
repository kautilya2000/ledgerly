import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

import { handleCarReply } from './quickLog';

interface CarJarvisModule {
  start(greeting: string): Promise<void>;
  ensure(greeting: string): Promise<void>;
  reply(text: string): Promise<void>;
  stop(): Promise<void>;
}

/** Local Android module in modules/car-jarvis (absent on iOS/web). */
const native = Platform.OS === 'android' ? requireOptionalNativeModule<CarJarvisModule>('LedgerlyCarJarvis') : null;

export const CAR_GREETING =
  'Hi, I’m Jarvis. Reply with an expense or income, like “50 dollars at Sam’s Club for fuel”, and I’ll log it.';

export const isCarJarvisAvailable = native !== null;

/** Turn on the Jarvis conversation; it's posted when a drive starts (or now, if already in the car). */
export async function startCarConversation(): Promise<void> {
  await native?.start(CAR_GREETING);
}

/** On app open: keep Jarvis in the car during a drive; otherwise remove its notification from the phone. */
export async function ensureCarConversation(): Promise<void> {
  await native?.ensure(CAR_GREETING);
}

/**
 * Android Auto only shows conversations with a message from the current
 * drive, so Jarvis greets when the car connects. Noticing that needs the
 * car's Bluetooth connection, which on Android 12+ is a "Nearby devices"
 * permission. Returns false if the user says no (then opening Ledgerly in the
 * car still works).
 */
export async function requestCarConnectPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) return true;
  const permission = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
  if (await PermissionsAndroid.check(permission)) return true;
  await AsyncStorage.setItem(BT_ASKED_KEY, '1');
  return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
}

const BT_ASKED_KEY = 'ledgerly.car.bluetooth-asked';

/** Ask once for people who turned the setting on before the permission existed. */
export async function requestCarConnectPermissionOnce(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) return;
  if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT)) return;
  if (await AsyncStorage.getItem(BT_ASKED_KEY)) return;
  await requestCarConnectPermission();
}

export async function stopCarConversation(): Promise<void> {
  await native?.stop();
}

/** Headless task "LedgerlyCarReply": one voice reply → log it → Jarvis answers in the car. */
export async function carReplyTask(data: { text?: string } | undefined): Promise<void> {
  const reply = await handleCarReply(data?.text ?? '');
  await native?.reply(reply);
}
