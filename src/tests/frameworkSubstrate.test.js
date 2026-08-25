import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import mediaSizes, {useMediaSizes} from '@helpers/mediaSizes';
import scrollbarWidth from '@helpers/dom/scrollbarWidth';
import createUnifiedSignal from '@helpers/solid/createUnifiedSignal';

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
  'src/helpers/solid/createUnifiedSignal.js',
  'src/helpers/solid/requestRAF.js',
  'src/helpers/solid/untrackActions.js',
  'src/index.js',
  'src/lib/apiManagerProxy.js',
  'src/lib/appImManager.js',
  'src/lib/appManagers/utils/useLockScreenShortcut.js',
  'src/lib/mainWorker/useAutoLock.js',
  'src/lib/richTextProcessor/wrapRichText.js',
  'src/lib/uiNotificationsManager.js'
];

describe('framework-neutral substrate', () => {
  it('uses an imperative getter/setter contract without losing updater semantics', () => {
    const signal = createUnifiedSignal(1);

    expect(signal()).toBe(1);
    expect(signal(2)).toBe(2);
    expect(signal((value) => value + 3)).toBe(5);
    expect(signal()).toBe(5);
  });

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

  it('records the remaining intentional compatibility boundaries', () => {
    expect(source('src/helpers/solid/appSettings.js')).toMatch(/from 'solid-js'/);
    expect(source('src/helpers/solid/folders.js')).toMatch(/from 'solid-js'/);
    expect(source('src/helpers/solid/peers.js')).toMatch(/from 'solid-js'/);
    expect(source('src/hooks/useProfileColors.js')).toMatch(/from 'solid-js'/);
    expect(source('src/lib/richTextProcessor/wrapEmojiText.js')).toMatch(/from 'solid-js'/);
    expect(source('src/lib/solidjs/compatibilityBoundary.js')).toMatch(/from 'solid-js'/);
    expect(source('src/lib/solidjs/hotReloadGuard.js')).toMatch(/from 'solid-js'/);
    expect(source('src/lib/appDialogsManager.js')).toMatch(/from 'solid-js\/web'/);
    expect(source('src/lib/appDialogsManager.js')).not.toMatch(/from 'solid-js\/store'/);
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
