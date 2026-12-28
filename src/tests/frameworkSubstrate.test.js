import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import mediaSizes, {useMediaSizes} from '@helpers/mediaSizes';
import scrollbarWidth from '@helpers/dom/scrollbarWidth';

const source = (relativePath) => readFileSync(resolve(process.cwd(), relativePath), 'utf8');

const autoLockMocks = vi.hoisted(() => ({
  getSettings: vi.fn()
}));

vi.mock('@config/debug', async(importOriginal) => {
  const actual = await importOriginal();
  return {...actual, default: false};
});
vi.mock('@lib/commonStateStorage', () => ({
  default: {
    get: autoLockMocks.getSettings
  }
}));

const neutralSubstrateFiles = [
  'src/environment/overlayScrollSupport.js',
  'src/helpers/dom/scrollbarWidth.js',
  'src/helpers/mediaSizes.js',
  'src/index.js',
  'src/lib/apiManagerProxy.js',
  'src/lib/appDialogsManager.js',
  'src/lib/appImManager.js',
  'src/lib/appManagers/utils/useLockScreenShortcut.js',
  'src/lib/mainWorker/useAutoLock.js',
  'src/lib/richTextProcessor/wrapEmojiText.js',
  'src/lib/richTextProcessor/wrapRichText.js',
  'src/lib/uiNotificationsManager.js'
];

describe('framework-neutral substrate', () => {
  it('exposes one live media-size owner to legacy and Vue callers', () => {
    expect(useMediaSizes()).toBe(mediaSizes);
    expect(typeof mediaSizes.addEventListener).toBe('function');
    expect(typeof mediaSizes.removeEventListener).toBe('function');
  });

  it('keeps scrollbar subscriptions idempotent and disposable', () => {
    const listener = vi.fn();
    const unsubscribe = scrollbarWidth.subscribe(listener);

    expect(typeof scrollbarWidth()).toBe('number');
    unsubscribe();
    unsubscribe();
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps runtime owners free of direct Solid state or lifecycle imports', () => {
    for(const relativePath of neutralSubstrateFiles) {
      const content = source(relativePath);
      expect(content, relativePath).not.toMatch(/from\s+['"]solid-js(?:\/store|\/web)?['"]/);
      expect(content, relativePath).not.toContain(`from 'solid-js'`);
    }
  });

  it('confirms legacy Solid compatibility boundaries have been removed', () => {
    expect(existsSync(resolve(process.cwd(), 'src/helpers/solid'))).toBe(false);
    expect(existsSync(resolve(process.cwd(), 'src/lib/solidjs'))).toBe(false);
    expect(existsSync(resolve(process.cwd(), 'src/hooks/useProfileColors.js'))).toBe(false);
    expect(source('src/lib/uiNotificationsManager.js')).toMatch(/joinDeepPath\('settings', 'notifications'\)/);
  });
});

describe('imperative auto-lock controller', () => {
  it('schedules locking only after all tabs are idle', async() => {
    const {useAutoLock} = await import('@lib/mainWorker/useAutoLock');
    const onLock = vi.fn();
    const port = {invokeVoid: vi.fn()};
    autoLockMocks.getSettings.mockResolvedValue({
      passcode: {
        enabled: true,
        autoLockTimeoutMins: 1
      }
    });
    vi.useFakeTimers();

    const controls = useAutoLock({
      getPort: () => port,
      getIsLocked: () => false,
      onLock
    });
    controls.setAreAllIdle(true);
    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(60 * 1000);

    expect(onLock).toHaveBeenCalledOnce();
    controls.dispose();
    vi.useRealTimers();
  });

  it('cancels a pending lock when an uninterrupted activity starts', async() => {
    const {useAutoLock} = await import('@lib/mainWorker/useAutoLock');
    const onLock = vi.fn();
    autoLockMocks.getSettings.mockResolvedValue({
      passcode: {
        enabled: true,
        autoLockTimeoutMins: 1
      }
    });
    vi.useFakeTimers();

    const controls = useAutoLock({
      getPort: () => ({invokeVoid: vi.fn()}),
      getIsLocked: () => false,
      onLock
    });
    controls.setAreAllIdle(true);
    await Promise.resolve();
    await Promise.resolve();
    controls.toggleUninteruptableActivity('audio', 'playing', true);
    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(60 * 1000);

    expect(onLock).not.toHaveBeenCalled();
    controls.dispose();
    vi.useRealTimers();
  });
});
