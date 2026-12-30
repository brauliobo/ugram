import {i18n} from '@lib/langPack';
import {attachClickEvent} from '@helpers/dom/clickEvent';

export const FILE_TYPE_FILTERS = [
  {id: 'all', label: 'All', langKey: 'Chart.Tooltip.All'},
  {id: 'pdf', label: 'PDF'},
  {id: 'documents', label: 'Docs'},
  {id: 'spreadsheets', label: 'Sheets & Slides'},
  {id: 'archives', label: 'Archives'},
  {id: 'media', label: 'Media', langKey: 'SharedMediaTab2'},
  {id: 'other', label: 'Other', langKey: 'Other'}
];

const SPREADSHEET_EXTENSIONS = new Set([
  'xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv', 'numbers',
  'ppt', 'pptx', 'pptm', 'odp', 'key'
]);

const DOCUMENT_EXTENSIONS = new Set([
  'doc', 'docx', 'docm', 'odt', 'rtf', 'txt', 'md', 'markdown',
  'epub', 'fb2', 'djvu', 'pages', 'tex', 'log', 'mobi', 'azw', 'azw3', 'chm'
]);

const ARCHIVE_EXTENSIONS = new Set([
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz',
  'zst', 'lz4', 'cab', 'iso', 'jar', 'war'
]);

const MEDIA_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'tiff', 'tif', 'heic', 'heif', 'avif', 'ico', 'raw', 'dng', 'psd',
  'mp4', 'mkv', 'mov', 'avi', 'webm', 'wmv', 'flv', 'm4v', '3gp',
  'mp3', 'wav', 'flac', 'ogg', 'oga', 'opus', 'aac', 'm4a', 'wma', 'aiff', 'mid', 'midi'
]);

const SPREADSHEET_MIMES = new Set([
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel.sheet.macroenabled.12',
  'application/vnd.oasis.opendocument.spreadsheet',
  'text/csv',
  'text/tab-separated-values',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint.presentation.macroenabled.12',
  'application/vnd.oasis.opendocument.presentation'
]);

const DOCUMENT_MIMES = new Set([
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-word.document.macroenabled.12',
  'application/vnd.oasis.opendocument.text',
  'application/rtf',
  'text/rtf',
  'text/plain',
  'text/markdown',
  'application/epub+zip',
  'application/x-fictionbook+xml',
  'image/vnd.djvu',
  'image/x-djvu'
]);

const ARCHIVE_MIMES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'application/x-tar',
  'application/gzip',
  'application/x-gzip',
  'application/x-bzip2',
  'application/x-xz',
  'application/zstd',
  'application/java-archive'
]);

const MEDIA_DOC_TYPES = new Set(['photo', 'video', 'audio', 'gif', 'voice', 'round']);
const MIN_VISIBLE_FILTERED_FILES = 10;
const MAX_AUTO_LOAD_PAGES = 5;

export function getDocumentFileName(doc) {
  if(!doc) return '';
  if(typeof doc.file_name === 'string' && doc.file_name) {
    return doc.file_name;
  }
  const attr = doc.attributes?.find((attribute) => attribute?._ === 'documentAttributeFilename');
  return typeof attr?.file_name === 'string' ? attr.file_name : '';
}

export function getFileExtension(fileName) {
  if(!fileName || typeof fileName !== 'string') return '';
  const trimmed = fileName.trim();
  const base = trimmed.split(/[\\/]/).pop() || '';
  const dotIdx = base.lastIndexOf('.');
  if(dotIdx <= 0 || dotIdx === base.length - 1) return '';
  return base.slice(dotIdx + 1).toLowerCase();
}

export function classifyDocumentFileType(doc) {
  if(!doc) return 'other';
  const ext = getFileExtension(getDocumentFileName(doc));
  const mime = String(doc.mime_type || '').toLowerCase().split(';')[0].trim();

  if(ext === 'pdf' || mime === 'application/pdf' || mime === 'application/x-pdf' || doc.type === 'pdf') {
    return 'pdf';
  }
  if(
    SPREADSHEET_EXTENSIONS.has(ext) ||
    SPREADSHEET_MIMES.has(mime) ||
    mime.includes('spreadsheetml') ||
    mime.includes('presentationml') ||
    mime.includes('ms-excel') ||
    mime.includes('ms-powerpoint')
  ) {
    return 'spreadsheets';
  }
  if(
    DOCUMENT_EXTENSIONS.has(ext) ||
    DOCUMENT_MIMES.has(mime) ||
    mime.includes('wordprocessingml')
  ) {
    return 'documents';
  }
  if(ARCHIVE_EXTENSIONS.has(ext) || ARCHIVE_MIMES.has(mime)) {
    return 'archives';
  }
  if(
    MEDIA_EXTENSIONS.has(ext) ||
    mime.startsWith('image/') ||
    mime.startsWith('video/') ||
    mime.startsWith('audio/') ||
    MEDIA_DOC_TYPES.has(doc.type)
  ) {
    return 'media';
  }
  return 'other';
}

export function getDocumentFromMessage(message) {
  if(!message) return undefined;
  if(message._ === 'document') return message;
  return message.media?.document;
}

export function matchesFileTypeFilter(message, filterId) {
  if(!filterId || filterId === 'all') return true;
  return classifyDocumentFileType(getDocumentFromMessage(message)) === filterId;
}

export function createFilterPillElement({id, label, langKey, active}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ds-pill ds-pill--subtle search-super-filter-pill';
  button.dataset.filterId = id;
  button.setAttribute('aria-pressed', active ? 'true' : 'false');
  if(active) {
    button.classList.add('is-active');
  }
  const textSpan = document.createElement('span');
  textSpan.className = 'search-super-filter-pill-label';
  textSpan.append(langKey ? i18n(langKey) : document.createTextNode(label));
  button.append(textSpan);
  return button;
}

function updateFilesFilterEmptyState(searchSuper, filesTab, visibleCount) {
  if(!filesTab?.contentTab) return;
  const existing = filesTab.contentTab.querySelector('.search-super-filter-empty');
  const isFiltered = searchSuper.activeFileTypeFilter && searchSuper.activeFileTypeFilter !== 'all';
  const shouldShowEmpty = isFiltered && visibleCount === 0 && (!!searchSuper.loaded.files || !filesTab.itemsTab.childElementCount);
  if(shouldShowEmpty) {
    if(!existing) {
      const empty = document.createElement('div');
      empty.className = 'search-super-filter-empty text-center content-empty no-select';
      empty.append(i18n('Chat.Search.NothingFound'));
      filesTab.contentTab.append(empty);
    }
    filesTab.hideOn?.classList.add('hide');
  } else {
    existing?.remove();
    if(filesTab.itemsTab.childElementCount) {
      filesTab.hideOn?.classList.remove('hide');
    }
  }
}

export function syncFilesFilterDOM(searchSuper) {
  const filesTab = searchSuper.mediaTabsMap?.get('files');
  if(!filesTab?.itemsTab) return 0;
  const filterId = searchSuper.activeFileTypeFilter || 'all';
  let visibleCount = 0;
  for(const child of Array.from(filesTab.itemsTab.children)) {
    const matches = filterId === 'all' || child.dataset.fileTypeCategory === filterId;
    child.classList.toggle('hide', !matches);
    if(matches) {
      ++visibleCount;
    }
  }
  updateFilesFilterEmptyState(searchSuper, filesTab, visibleCount);
  return visibleCount;
}

export function updateFilesFilterBarActive(searchSuper) {
  const bar = searchSuper.filesFilterBar;
  if(!bar) return;
  const activeId = searchSuper.activeFileTypeFilter || 'all';
  for(const pill of Array.from(bar.children)) {
    const isActive = pill.dataset.filterId === activeId;
    pill.classList.toggle('is-active', isActive);
    pill.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }
}

function setFilesFilterLoading(searchSuper, loading) {
  const filesTab = searchSuper.mediaTabsMap?.get('files');
  if(!filesTab?.contentTab) return;
  const existing = filesTab.contentTab.querySelector('.search-super-filter-loading');
  if(loading) {
    if(!existing) {
      const indicator = document.createElement('div');
      indicator.className = 'search-super-filter-loading text-center content-empty no-select';
      indicator.append(i18n('Loading'));
      filesTab.contentTab.append(indicator);
    }
  } else {
    existing?.remove();
  }
}

export async function setFilesTypeFilter(searchSuper, filterId) {
  const nextFilter = filterId || 'all';
  searchSuper.activeFileTypeFilter = nextFilter;
  const loadToken = ++searchSuper.filesFilterLoadToken;
  updateFilesFilterBarActive(searchSuper);
  let visibleCount = syncFilesFilterDOM(searchSuper);
  if(nextFilter === 'all' || visibleCount >= MIN_VISIBLE_FILTERED_FILES || searchSuper.loaded.files) {
    setFilesFilterLoading(searchSuper, false);
    return;
  }
  const middleware = searchSuper.middleware.get();
  if(visibleCount === 0 && !searchSuper.loaded.files) {
    setFilesFilterLoading(searchSuper, true);
  }
  try {
    for(let page = 0; page < MAX_AUTO_LOAD_PAGES; ++page) {
      if(!middleware() || loadToken !== searchSuper.filesFilterLoadToken || searchSuper.loaded.files) {
        break;
      }
      await searchSuper.load(true);
      if(!middleware() || loadToken !== searchSuper.filesFilterLoadToken) {
        break;
      }
      visibleCount = syncFilesFilterDOM(searchSuper);
      if(visibleCount > 0) {
        setFilesFilterLoading(searchSuper, false);
      }
      if(visibleCount >= MIN_VISIBLE_FILTERED_FILES) {
        break;
      }
    }
  } finally {
    if(middleware() && loadToken === searchSuper.filesFilterLoadToken) {
      setFilesFilterLoading(searchSuper, false);
      syncFilesFilterDOM(searchSuper);
    }
  }
}

export function resetFilesTypeFilter(searchSuper) {
  searchSuper.activeFileTypeFilter = 'all';
  searchSuper.filesFilterLoadToken = (searchSuper.filesFilterLoadToken || 0) + 1;
  updateFilesFilterBarActive(searchSuper);
  const filesTab = searchSuper.mediaTabsMap?.get('files');
  filesTab?.contentTab?.querySelector('.search-super-filter-empty')?.remove();
  filesTab?.contentTab?.querySelector('.search-super-filter-loading')?.remove();
}

export function attachFilesFilterBar(searchSuper, filesTab) {
  if(!filesTab?.contentTab) return;
  searchSuper.activeFileTypeFilter = 'all';
  searchSuper.filesFilterLoadToken = 0;
  const bar = document.createElement('div');
  bar.className = 'search-super-filter-bar search-super-files-filter-bar';
  bar.setAttribute('role', 'group');
  bar.dataset.testid = 'search-super-files-filter-bar';
  for(const item of FILE_TYPE_FILTERS) {
    const pill = createFilterPillElement({
      id: item.id,
      label: item.label,
      langKey: item.langKey,
      active: item.id === 'all'
    });
    attachClickEvent(pill, () => {
      void setFilesTypeFilter(searchSuper, item.id);
    }, {listenerSetter: searchSuper.listenerSetter});
    bar.append(pill);
  }
  filesTab.contentTab.prepend(bar);
  searchSuper.filesFilterBar = bar;
}
