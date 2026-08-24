export type UgramForwardMode = 'default' | 'hideSender' | 'dropCaptions';
export type UgramTranslationProvider = 'telegram' | 'local';

export function getForwardFlags(mode: UgramForwardMode | undefined) {
  return {
    dropAuthor:   mode === 'hideSender' || mode === 'dropCaptions',
    dropCaptions: mode === 'dropCaptions'
  };
}
