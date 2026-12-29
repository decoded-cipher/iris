import { textGroup } from '../kit.js';

export const SETTINGS_TEXT = textGroup('settings', {
  title: 'Settings',
  format: 'Format',
  auto: 'Same as original',
  autoHint: 'Keeps the format of the picture you opened.',
  webpHint: 'Small files. Good for most pictures.',
  avifHint: 'The smallest files, but slower to save.',
  jpegHint: 'Works everywhere. Clear areas turn white.',
  pngHint: 'Full quality and larger files. Keeps clear areas.',
  notSupported: 'Not in this browser',
  quality: 'Quality',
  stripMetadata: 'Remove location and camera details',
  metadataHint: 'Kept only when a JPEG is saved as a JPEG and nothing is redacted.',
  rememberStyle: 'Remember my drawing colour and width',
  reset: 'Reset',
  done: 'Done',
});
