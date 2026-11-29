import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * Single source of truth for the app's identity. Change APP_NAME here and the
 * Siri phrase ("Hey Siri, log an expense in Ledgerly"), notification copy and
 * PDF branding all follow (they read it through expo-constants).
 */
const APP_NAME = 'Ledgerly';
const BUNDLE_ID = 'com.ledgerly.app';
const SCHEME = 'ledgerly';

const googleIosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: APP_NAME,
  slug: 'ledgerly',
  scheme: SCHEME,
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    usesAppleSignIn: false,
    // App Intents require iOS 16.4+.
    deploymentTarget: '16.4',
    infoPlist: {
      NSFaceIDUsageDescription: `${APP_NAME} uses Face ID to keep your finances private.`,
      NSMicrophoneUsageDescription: `${APP_NAME} uses the microphone so you can log transactions by voice with Jarvis.`,
      NSSpeechRecognitionUsageDescription: `${APP_NAME} converts your speech to text on-device to log transactions.`,
      UIBackgroundModes: ['remote-notification'],
      // Statements saved by the app appear in Files → On My iPhone → Ledgerly.
      UIFileSharingEnabled: true,
      LSSupportsOpeningDocumentsInPlace: true,
      // Siri can ask follow-up questions ("What did you spend?") for our App Intents.
      NSSiriUsageDescription: `${APP_NAME} uses Siri so you can log expenses and income hands-free.`,
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#0B0F19',
    },
    permissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.SCHEDULE_EXACT_ALARM',
    ],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: false,
        data: [{ scheme: SCHEME }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-web-browser',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: '#F8FAFC',
        dark: { backgroundColor: '#0B0F19' },
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#10B981',
      },
    ],
    [
      'expo-local-authentication',
      { faceIDPermission: `${APP_NAME} uses Face ID to keep your finances private.` },
    ],
    [
      'expo-speech-recognition',
      {
        microphonePermission: `${APP_NAME} uses the microphone so you can log transactions by voice with Jarvis.`,
        speechRecognitionPermission: `${APP_NAME} converts your speech to text on-device to log transactions.`,
        androidSpeechServicePackages: ['com.google.android.googlequicksearchbox'],
      },
    ],
    // Siri / Shortcuts: Swift intents live in app-intents/ (compiled via inline modules).
    'expo-app-intents',
    // Keeps later `pod install` runs working with inline modules (see the plugin for details).
    './plugins/withSyncedGroupPodfileFix',
    // Android launcher shortcuts + Google Assistant "open app feature".
    './plugins/withAndroidVoiceShortcuts',
    // Android home-screen widget: one-tap voice logging + this month's totals.
    [
      'react-native-android-widget',
      {
        widgets: [
          {
            name: 'VoiceLog',
            label: `${APP_NAME} voice`,
            description: 'Tap the mic to log an expense by voice',
            minWidth: '250dp',
            minHeight: '110dp',
            targetCellWidth: 4,
            targetCellHeight: 2,
            resizeMode: 'horizontal|vertical',
            widgetCategory: 'home_screen',
            previewImage: './assets/images/widget-preview.png',
            // Android refreshes at most every 30 min; the app also pushes updates when totals change.
            updatePeriodMillis: 1800000,
          },
        ],
      },
    ],
    ...(googleIosUrlScheme
      ? ([['@react-native-google-signin/google-signin', { iosUrlScheme: googleIosUrlScheme }]] as [
          string,
          Record<string, unknown>,
        ][])
      : []),
  ],
  experiments: {
    typedRoutes: true,
    inlineModules: {
      watchedDirectories: ['app-intents'],
    },
  },
  extra: {
    appName: APP_NAME,
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    llmProvider: process.env.EXPO_PUBLIC_LLM_PROVIDER ?? 'gemini',
  },
});
