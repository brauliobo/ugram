import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({matches: false, addEventListener: () => {}, removeEventListener: () => {}});
  }
});

import appDownloadManager from '@lib/appDownloadManager';
import {resetPlatformAdapter} from '@/ugram/platform';
import {
  canAndroidSystemShare,
  isAndroidNativeFilesSupported,
  openMediaWithAndroidSystem,
  shareMessageWithAndroidSystem,
  shareMessagesWithAndroidSystem
} from '@/ugram/androidShare';

describe('Android native APK/file open without redownload & Android-only system share', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.__ugramAndroidBridge;
    resetPlatformAdapter();
  });

  it('disables native system file-open and system share actions completely on Web', () => {
    delete window.__ugramAndroidBridge;
    resetPlatformAdapter();
    expect(isAndroidNativeFilesSupported()).toBe(false);
    expect(canAndroidSystemShare()).toBe(false);
  });

  it('opens already-saved APK immediately without redownloading, and downloads once when missing', async() => {
    const savedFiles = new Map([['doc_9001', '/storage/Download/Ugram/doc_9001/ugram.apk']]);
    const openSavedFile = vi.fn(() => true);
    const shareFileToSystem = vi.fn(() => true);
    const shareFilesToSystem = vi.fn(() => true);
    const shareToSystem = vi.fn();

    window.__ugramAndroidBridge = {
      openExternal: vi.fn(),
      hasSavedFile: vi.fn((key) => savedFiles.has(key)),
      getSavedFilePath: vi.fn((key) => savedFiles.get(key) || ''),
      openSavedFile,
      saveFileToPublicStorage: vi.fn(() => true),
      shareFileToSystem,
      shareFilesToSystem,
      shareToSystem
    };
    resetPlatformAdapter();

    expect(isAndroidNativeFilesSupported()).toBe(true);
    expect(canAndroidSystemShare()).toBe(true);

    const downloadSpy = vi.spyOn(appDownloadManager, 'downloadMedia').mockImplementation(async(opts) =>
      new Blob([new Uint8Array([1, 2, 3, 4])], {type: opts?.media?.mime_type || 'application/octet-stream'})
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async(url) => {
      const parsed = new URL(String(url), 'http://localhost:18181');
      const key = parsed.searchParams.get('key');
      const name = parsed.searchParams.get('name');
      const filePath = `/storage/Download/Ugram/${key}/${name}`;
      savedFiles.set(key, filePath);
      return {
        ok: true,
        status: 200,
        json: async() => ({ok: true, fileKey: key, filePath, fileName: name, size: 4})
      };
    });

    // 1. APK already saved on Android disk -> opens immediately with ZERO re-download
    const apkDocCached = {_: 'document', id: 9001, file_name: 'ugram.apk', mime_type: 'application/vnd.android.package-archive'};
    expect(await openMediaWithAndroidSystem(apkDocCached)).toBe(true);
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(openSavedFile).toHaveBeenCalledWith(
      '/storage/Download/Ugram/doc_9001/ugram.apk',
      'application/vnd.android.package-archive'
    );

    // 2. Uncached PDF file -> downloads once, streams via POST /__android_file, and opens with system
    const pdfDoc = {_: 'document', id: 9002, file_name: 'report.pdf', mime_type: 'application/pdf'};
    expect(await openMediaWithAndroidSystem(pdfDoc)).toBe(true);
    expect(downloadSpy).toHaveBeenCalledOnce();
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/__android_file?key=doc_9002');
    expect(openSavedFile).toHaveBeenLastCalledWith(
      '/storage/Download/Ugram/doc_9002/report.pdf',
      'application/pdf'
    );

    // 3. Tapping the same PDF a second time opens directly without re-downloading
    downloadSpy.mockClear();
    fetchSpy.mockClear();
    expect(await openMediaWithAndroidSystem(pdfDoc)).toBe(true);
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();

    // 4. Share text message -> Android ACTION_SEND text/plain
    expect(await shareMessageWithAndroidSystem({
      message: {_: 'message', message: 'Check this out'},
      linkUrl: 'https://ugram.dev'
    })).toBe(true);
    expect(shareToSystem).toHaveBeenCalledWith('', 'Check this out', 'https://ugram.dev');

    // 5. Share media message -> Android ACTION_SEND with FileProvider file + caption
    expect(await shareMessageWithAndroidSystem({
      message: {_: 'message', message: 'Latest APK', media: {_: 'messageMediaDocument', document: apkDocCached}}
    })).toBe(true);
    expect(shareFileToSystem).toHaveBeenCalledWith(
      '/storage/Download/Ugram/doc_9001/ugram.apk',
      'application/vnd.android.package-archive',
      'Latest APK',
      'ugram.apk'
    );

    // 6. Share multiple selected media messages -> Android ACTION_SEND_MULTIPLE
    expect(await shareMessagesWithAndroidSystem([
      {_: 'message', message: 'APK', media: {_: 'messageMediaDocument', document: apkDocCached}},
      {_: 'message', message: 'PDF', media: {_: 'messageMediaDocument', document: pdfDoc}}
    ])).toBe(true);
    expect(shareFilesToSystem).toHaveBeenCalledWith(
      JSON.stringify([
        '/storage/Download/Ugram/doc_9001/ugram.apk',
        '/storage/Download/Ugram/doc_9002/report.pdf'
      ]),
      '*/*',
      'APK\n\nPDF'
    );
  });
});
