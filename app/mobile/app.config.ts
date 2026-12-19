import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Bar Staff',
  slug: 'bar-staff',
  scheme: 'barapp',
  userInterfaceStyle: 'automatic',
  android: {
    ...config.android,
    package: 'com.barmanagement.staff',
    // FCM config for push. Never committed: EAS supplies it as a file env var, local runs point at a file outside the repo.
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
  },
  ios: {
    ...config.ios,
    bundleIdentifier: 'com.barmanagement.staff',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-notifications',
    [
      'expo-camera',
      {
        cameraPermission: 'ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงินและตั๋วเข้างาน',
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ],
  ],
  // `eas init` writes the id; until then EAS_PROJECT_ID supplies it. No credential file is committed.
  extra: { ...config.extra, eas: { projectId: process.env.EAS_PROJECT_ID } },
  experiments: {
    ...config.experiments,
    typedRoutes: true,
  },
});
