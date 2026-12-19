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
  },
  ios: {
    ...config.ios,
    bundleIdentifier: 'com.barmanagement.staff',
  },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-camera',
      {
        cameraPermission: 'ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงินและตั๋วเข้างาน',
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ],
  ],
  experiments: {
    ...config.experiments,
    typedRoutes: true,
  },
});
