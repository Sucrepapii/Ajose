import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ng.ajose.app',
  appName: 'Ajose',
  webDir: 'out',
  server: {
    url: 'https://ajose.ng',
    cleartext: false,
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#0B3022',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
