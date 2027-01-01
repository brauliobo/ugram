import backend from '@backend';

const IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp', 'svg'
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv'
]);

const AUDIO_EXTENSIONS = new Set([
  'mp3', 'flac', 'm4a', 'mp4a', 'ogg', 'oga', 'opus', 'aac'
]);

const OOXML_EXTENSIONS = new Set(['docx', 'pptx', 'xlsx']);
const ODF_EXTENSIONS = new Set(['odt', 'odp', 'ods']);

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'json', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx',
  'py', 'html', 'htm', 'css', 'scss', 'yml', 'yaml', 'csv', 'log', 'xml',
  'sh', 'bash', 'rs', 'go', 'java', 'c', 'h', 'cpp', 'hpp', 'rb', 'php',
  'sql', 'toml', 'ini', 'conf', 'env'
]);

const OOXML_MIMES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

const ODF_MIMES = new Set([
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.presentation',
  'application/vnd.oasis.opendocument.spreadsheet'
]);

export const MAX_CACHED_FILE_SIZE = 25 * 1024 * 1024;
export const MAX_AUTO_DOWNLOAD_SIZE = 10 * 1024 * 1024;
export const MAX_TEXT_PREVIEW_SIZE = 2 * 1024 * 1024;

export function getDocumentExtension(doc) {
  const fileName = backend.model.media.documentName(doc);
  if(!fileName || typeof fileName !== 'string') {
    return '';
  }
  const lastDot = fileName.lastIndexOf('.');
  if(lastDot <= 0 || lastDot === fileName.length - 1) {
    return '';
  }
  return fileName.slice(lastDot + 1).trim().toLowerCase().split(/\s+/, 1)[0] || '';
}

export function classifyDocumentThumbnailKind(doc) {
  if(!doc || typeof doc !== 'object') {
    return null;
  }

  const mime = String(backend.model.media.mimeType(doc) || '').toLowerCase().split(';', 1)[0].trim();
  const ext = getDocumentExtension(doc);

  if(mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if(mime === 'application/epub+zip' || ext === 'epub') {
    return 'epub';
  }
  if(OOXML_MIMES.has(mime) || OOXML_EXTENSIONS.has(ext)) {
    return 'ooxml';
  }
  if(ODF_MIMES.has(mime) || ODF_EXTENSIONS.has(ext)) {
    return 'odf';
  }
  if(mime === 'application/vnd.comicbook+zip' || mime === 'application/x-cbz' || ext === 'cbz') {
    return 'cbz';
  }
  if(mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return 'image';
  }
  if(mime.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) {
    return 'video';
  }
  if(mime.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext)) {
    return 'audio';
  }
  if(
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    TEXT_EXTENSIONS.has(ext)
  ) {
    return 'text';
  }

  return null;
}

export function getMaxAutoDownloadSize(kind) {
  if(kind === 'text') {
    return MAX_TEXT_PREVIEW_SIZE;
  }
  return MAX_AUTO_DOWNLOAD_SIZE;
}

export function canGenerateDocumentThumbnail(doc) {
  if(!doc || !doc.id) {
    return false;
  }
  const kind = classifyDocumentThumbnailKind(doc);
  if(!kind) {
    return false;
  }
  const size = Number(doc.size || 0);
  if(size < 0) {
    return false;
  }
  if(kind === 'text' && size > MAX_TEXT_PREVIEW_SIZE) {
    return false;
  }
  if(size > MAX_CACHED_FILE_SIZE) {
    return false;
  }
  return true;
}
