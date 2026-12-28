import {i18n} from '@lib/langPack';
import {formatBytesParts} from '@helpers/formatBytesPure';

const I18N_UNITS = ['FileSize.B', 'FileSize.KB', 'FileSize.MB', 'FileSize.GB', 'FileSize.TB', 'FileSize.PB'];

export default function formatBytes(bytes, decimals = 'auto') {
  const {unitIndex, value} = formatBytesParts(bytes, decimals);
  return i18n(I18N_UNITS[unitIndex], [value]);
}
