import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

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

/** Post the Jarvis conversation that Android Auto shows. */
export async function startCarConversation(): Promise<void> {
  await native?.start(CAR_GREETING);
}

/** Put the conversation back if it was dismissed (call on app launch while the setting is on). */
export async function ensureCarConversation(): Promise<void> {
  await native?.ensure(CAR_GREETING);
}

export async function stopCarConversation(): Promise<void> {
  await native?.stop();
}

/** Headless task "LedgerlyCarReply": one voice reply → log it → Jarvis answers in the car. */
export async function carReplyTask(data: { text?: string } | undefined): Promise<void> {
  const reply = await handleCarReply(data?.text ?? '');
  await native?.reply(reply);
}
