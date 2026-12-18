export default ({ config }) => ({
  ...config,
  name: 'FoodGuard AI',
  slug: 'foodguard-ai',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'foodguard',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  icon: './assets/images/icon.png',
  splash: {
    image: './assets/images/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#14532D',
  },
  android: {
    package: 'ai.foodguard.app',
    adaptiveIcon: {
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
      backgroundColor: '#14532D',
    },
    permissions: ['CAMERA', 'POST_NOTIFICATIONS', 'READ_MEDIA_IMAGES'],
  },
  plugins: [
    'expo-font',
    'expo-secure-store',
    ['expo-image-picker', { photosPermission: 'FoodGuard uses your photos so you can add a picture of an actual food item.', cameraPermission: 'FoodGuard uses your camera to photograph an actual food item.' }],
    ['expo-notifications', { icon: './assets/images/android-icon-monochrome.png', color: '#16A34A', defaultChannel: 'foodguard-expiry-reminders' }],
  ],
  extra: { ...config.extra, eas: { ...config.extra?.eas, projectId: process.env.EXPO_PUBLIC_PROJECT_ID || undefined } },
});
