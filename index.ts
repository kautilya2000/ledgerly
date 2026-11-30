// App entry. Expo Router renders the app; on Android we also register:
// - the headless task that draws the home-screen widget,
// - "QuickCapture": the small Jarvis card the home-screen mic opens over the home screen,
// - "LedgerlyCarReply": handles voice replies from the Android Auto "Jarvis" conversation.
import 'expo-router/entry';

import { AppRegistry, Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './src/widget/widgetTaskHandler';

if (Platform.OS === 'android') {
  registerWidgetTaskHandler(widgetTaskHandler);
  AppRegistry.registerComponent('QuickCapture', () => require('./src/quick-capture/QuickCaptureRoot').QuickCaptureRoot);
  AppRegistry.registerHeadlessTask('LedgerlyCarReply', () => require('./src/services/carJarvis').carReplyTask);
}
