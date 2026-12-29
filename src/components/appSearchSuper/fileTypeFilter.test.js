import {describe, expect, it, vi} from 'vitest';

vi.mock('@lib/langPack', () => ({
  i18n: (key) => document.createTextNode(key)
}));

import {
  FILE_TYPE_FILTERS,
  attachFilesFilterBar,
  classifyDocumentFileType,
  getDocumentFileName,
  getFileExtension,
  matchesFileTypeFilter,
  resetFilesTypeFilter,
  setFilesTypeFilter,
  syncFilesFilterDOM
} from './fileTypeFilter';

function makeDoc({fileName, mimeType, type, attrFileName} = {}) {
  return {
    _: 'document',
    file_name: fileName,
    mime_type: mimeType,
    type,
    attributes: attrFileName ? [{_: 'documentAttributeFilename', file_name: attrFileName}] : []
  };
}

function makeMessage(doc) {
  return {
    _: 'message',
    media: {
      _: 'messageMediaDocument',
      document: doc
    }
  };
}

describe('fileTypeFilter classification', () => {
  it('exports all expected file filter categories', () => {
    expect(FILE_TYPE_FILTERS.map((f) => f.id)).toEqual([
      'all',
      'pdf',
      'documents',
      'spreadsheets',
      'archives',
      'media',
      'other'
    ]);
  });

  it('extracts filenames and normalized extensions including uppercase and path segments', () => {
    expect(getDocumentFileName(makeDoc({fileName: 'Report.PDF'}))).toBe('Report.PDF');
    expect(getDocumentFileName(makeDoc({attrFileName: 'notes.DOCX'}))).toBe('notes.DOCX');
    expect(getFileExtension('Report.PDF')).toBe('pdf');
    expect(getFileExtension('archive.tar.GZ')).toBe('gz');
    expect(getFileExtension('.gitignore')).toBe('');
    expect(getFileExtension('README')).toBe('');
  });

  it('classifies PDF files by extension, MIME type, or document type', () => {
    expect(classifyDocumentFileType(makeDoc({fileName: 'invoice.pdf'}))).toBe('pdf');
    expect(classifyDocumentFileType(makeDoc({fileName: 'CONTRACT.PDF'}))).toBe('pdf');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'application/pdf'}))).toBe('pdf');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'application/pdf; charset=utf-8'}))).toBe('pdf');
    expect(classifyDocumentFileType(makeDoc({type: 'pdf'}))).toBe('pdf');
  });

  it('classifies documents (Word, plain text, ebooks, markdown, DjVu)', () => {
    expect(classifyDocumentFileType(makeDoc({fileName: 'proposal.docx'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({fileName: 'LEGACY.DOC'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({fileName: 'book.epub'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({fileName: 'notes.txt'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({fileName: 'readme.MD'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'application/msword'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    }))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'text/plain'}))).toBe('documents');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'image/vnd.djvu'}))).toBe('documents');
  });

  it('classifies spreadsheets and presentations', () => {
    expect(classifyDocumentFileType(makeDoc({fileName: 'budget.xlsx'}))).toBe('spreadsheets');
    expect(classifyDocumentFileType(makeDoc({fileName: 'DATA.CSV'}))).toBe('spreadsheets');
    expect(classifyDocumentFileType(makeDoc({fileName: 'deck.pptx'}))).toBe('spreadsheets');
    expect(classifyDocumentFileType(makeDoc({fileName: 'sheet.ods'}))).toBe('spreadsheets');
    expect(classifyDocumentFileType(makeDoc({
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }))).toBe('spreadsheets');
    expect(classifyDocumentFileType(makeDoc({
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    }))).toBe('spreadsheets');
  });

  it('classifies archives by extension and MIME type', () => {
    expect(classifyDocumentFileType(makeDoc({fileName: 'backup.zip'}))).toBe('archives');
    expect(classifyDocumentFileType(makeDoc({fileName: 'PHOTOS.RAR'}))).toBe('archives');
    expect(classifyDocumentFileType(makeDoc({fileName: 'release.7z'}))).toBe('archives');
    expect(classifyDocumentFileType(makeDoc({fileName: 'logs.tar.gz'}))).toBe('archives');
    expect(classifyDocumentFileType(makeDoc({fileName: 'dump.zst'}))).toBe('archives');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'application/x-7z-compressed'}))).toBe('archives');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'application/zip'}))).toBe('archives');
  });

  it('classifies uncompressed media documents by extension, MIME, or doc type', () => {
    expect(classifyDocumentFileType(makeDoc({fileName: 'raw_shot.PNG'}))).toBe('media');
    expect(classifyDocumentFileType(makeDoc({fileName: 'clip.mkv'}))).toBe('media');
    expect(classifyDocumentFileType(makeDoc({fileName: 'track.flac'}))).toBe('media');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'image/webp'}))).toBe('media');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'video/mp4'}))).toBe('media');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'audio/mpeg'}))).toBe('media');
    expect(classifyDocumentFileType(makeDoc({type: 'photo'}))).toBe('media');
  });

  it('falls back to other for executables, code, unknown, or missing docs', () => {
    expect(classifyDocumentFileType(makeDoc({fileName: 'installer.apk'}))).toBe('other');
    expect(classifyDocumentFileType(makeDoc({fileName: 'app.dmg'}))).toBe('other');
    expect(classifyDocumentFileType(makeDoc({fileName: 'config.json', mimeType: 'application/json'}))).toBe('other');
    expect(classifyDocumentFileType(makeDoc({mimeType: 'application/octet-stream'}))).toBe('other');
    expect(classifyDocumentFileType(undefined)).toBe('other');
  });

  it('matches messages against filter IDs including all', () => {
    const pdfMsg = makeMessage(makeDoc({attrFileName: 'statement.PDF'}));
    expect(matchesFileTypeFilter(pdfMsg, 'all')).toBe(true);
    expect(matchesFileTypeFilter(pdfMsg, 'pdf')).toBe(true);
    expect(matchesFileTypeFilter(pdfMsg, 'archives')).toBe(false);
    expect(matchesFileTypeFilter(undefined, 'other')).toBe(true);
  });

  it('filters DOM items, auto-loads bounded pages when few matches exist, and resets cleanly', async() => {
    const contentTab = document.createElement('div');
    const section = document.createElement('div');
    const itemsTab = document.createElement('div');
    section.append(itemsTab);
    contentTab.append(section);

    const addItem = (category) => {
      const el = document.createElement('div');
      el.dataset.fileTypeCategory = category;
      itemsTab.append(el);
      return el;
    };
    const pdfEl = addItem('pdf');
    const zipEl = addItem('archives');

    let loadCalls = 0;
    const filesTab = {type: 'files', contentTab, itemsTab, hideOn: section};
    const searchSuper = {
      loaded: {files: false},
      mediaTabsMap: new Map([['files', filesTab]]),
      middleware: {get: () => () => true},
      load: vi.fn(async() => {
        ++loadCalls;
        if(loadCalls >= 2) {
          searchSuper.loaded.files = true;
        }
      })
    };

    attachFilesFilterBar(searchSuper, filesTab);
    expect(searchSuper.filesFilterBar.children).toHaveLength(FILE_TYPE_FILTERS.length);

    await setFilesTypeFilter(searchSuper, 'pdf');
    expect(pdfEl.classList.contains('hide')).toBe(false);
    expect(zipEl.classList.contains('hide')).toBe(true);
    expect(searchSuper.load).toHaveBeenCalledTimes(2);
    expect(contentTab.querySelector('.search-super-filter-empty')).toBeNull();

    await setFilesTypeFilter(searchSuper, 'spreadsheets');
    expect(pdfEl.classList.contains('hide')).toBe(true);
    expect(zipEl.classList.contains('hide')).toBe(true);
    expect(contentTab.querySelector('.search-super-filter-empty')).not.toBeNull();

    resetFilesTypeFilter(searchSuper);
    expect(searchSuper.activeFileTypeFilter).toBe('all');
    expect(syncFilesFilterDOM(searchSuper)).toBe(2);
    expect(contentTab.querySelector('.search-super-filter-empty')).toBeNull();
  });
});
