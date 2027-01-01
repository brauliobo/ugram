import backend from '@backend';

export function truncatePreviewText(raw, maxLen = 60) {
  if(typeof raw !== 'string') {
    return '';
  }
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if(!normalized) {
    return '';
  }
  if(normalized.length <= maxLen) {
    return normalized;
  }
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function getMediaPreviewLabel(media, options) {
  return backend.model.media.previewLabel(media, options);
}
