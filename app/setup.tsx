import { Redirect } from 'expo-router';

/**
 * ledgerly://setup?url=…&key=… opened on a phone that's already connected:
 * nothing to do (the setup screen handles links before the app is connected).
 */
export default function SetupLinkRoute() {
  return <Redirect href="/" />;
}
