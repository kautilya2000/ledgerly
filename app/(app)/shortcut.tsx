import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Target of Android launcher shortcuts and Google Assistant
 * ("Hey Google, open log expense in Ledgerly"): ledgerly://shortcut?feature=…
 */
export default function ShortcutRoute() {
  const { feature } = useLocalSearchParams<{ feature?: string }>();
  const value = (feature ?? '').toLowerCase().replace(/\s+/g, '_');

  if (value === 'jarvis' || value.includes('voice')) return <Redirect href="/jarvis" />;
  if (value.includes('income') || value.includes('salary')) {
    return <Redirect href={{ pathname: '/transaction/editor', params: { type: 'credit' } }} />;
  }
  if (value.includes('expense') || value.includes('spend')) {
    return <Redirect href={{ pathname: '/transaction/editor', params: { type: 'debit' } }} />;
  }
  return <Redirect href="/" />;
}
