import { Platform } from 'react-native';

import { env } from '@/lib/env';

export interface TourStep {
  id: string;
  /** Registered target to spotlight; omit for a centered card. */
  target?: string;
  title: string;
  body: string;
  /** Skip this step when its target isn't on screen (e.g. no household yet). */
  optional?: boolean;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    title: `Welcome to ${env.appName}`,
    body: 'A 30-second tour of where everything is. You can skip it now and replay it any time from Profile.',
  },
  {
    id: 'balance',
    target: 'balance',
    title: 'Your money at a glance',
    body: 'Net balance, salary credited and what you’ve spent this month, plus your savings rate. It updates the moment anyone logs an entry.',
  },
  {
    id: 'view-toggle',
    target: 'view-toggle',
    optional: true,
    title: 'Personal or family',
    body: 'Switch between your own ledger and the household’s shared view. Family totals are converted to the household currency.',
  },
  {
    id: 'quick-actions',
    target: 'quick-actions',
    title: 'Add entries by hand',
    body: 'Log salary or other income, or an expense. Categories and merchant logos are picked automatically as you type.',
  },
  {
    id: 'orb',
    target: 'orb',
    title: 'Just tell Jarvis',
    body: 'Tap and say “$50 at Sam’s Club for fuel” or “salary credited 4,500 from Acme”. Jarvis saves it and confirms out loud. Long-press for the manual form.',
  },
  {
    id: 'analytics',
    target: 'tab-analytics',
    title: 'Where the money goes',
    body: 'Spending by category, income vs. expenses over six months, and your top merchants.',
  },
  {
    id: 'reports',
    target: 'tab-reports',
    title: 'Monthly statements',
    body: 'On the 1st of every month you get a PDF statement for last month. Download it or share it with family in one tap.',
  },
  {
    id: 'profile',
    target: 'tab-profile',
    title: 'Make it yours',
    body: 'Your name and photo, country & currency, family household and invite code, Jarvis language and hands-free “Hey Jarvis”, Face ID lock, and this tour.',
  },
  {
    id: 'done',
    title: 'You’re all set!',
    body:
      Platform.OS === 'android'
        ? 'Tip: add the Jarvis mic widget to your home screen (long-press the home screen → Widgets → Ledgerly) to log by voice in one tap.'
        : `Tip: say “Hey Siri, log an expense in ${env.appName}” to add one without opening the app.`,
  },
];
