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
  version: '1.0.10',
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
    versionCode: 11,
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundImage: './assets/images/adaptive-icon-background.png',
      backgroundColor: '#2D6FB8',
    },
    permissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.CAMERA',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.SCHEDULE_EXACT_ALARM',
    ],
    // In the app template for the development error overlay only.
    blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW'],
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
        color: '#3E86D3',
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: `${APP_NAME} uses your photos only when you choose a profile picture.`,
        cameraPermission: `${APP_NAME} uses the camera only when you take a profile picture.`,
        // Don't pass microphonePermission: false here: that strips RECORD_AUDIO, which Jarvis needs.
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
    // Home-screen mic opens a small Jarvis card over the home screen (no full app).
    './plugins/withQuickCapture',
    // Android home-screen widget: a 1×1 Jarvis mic for one-tap voice logging (no data shown).
    [
      'react-native-android-widget',
      {
        widgets: [
          {
            name: 'VoiceLog',
            label: 'Hey Jarvis',
            description: 'Tap to log an expense or income by voice',
            // One home-screen cell, the same footprint as an app icon.
            minWidth: '40dp',
            minHeight: '40dp',
            targetCellWidth: 1,
            targetCellHeight: 1,
            resizeMode: 'horizontal|vertical',
            widgetCategory: 'home_screen',
            previewImage: './assets/images/widget-preview.png',
            // Static design (no data), so Android never needs to refresh it on a timer.
            updatePeriodMillis: 0,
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
