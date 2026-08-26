import {beforeEach, describe, expect, it, vi} from 'vitest';

const disposeActiveAuthFlow = vi.fn();
const blurActiveElement = vi.fn();

vi.mock('@config/modes', () => ({default: {test: true}}));
vi.mock('@helpers/dom/blurActiveElement', () => ({default: blurActiveElement}));
vi.mock('@lib/appDialogsManager', () => ({default: {start: vi.fn()}}));
vi.mock('@helpers/schedulers', () => ({
  doubleRaf: vi.fn().mockResolvedValue(undefined),
  fastRaf: vi.fn()
}));
vi.mock('@/pages/mountAuthFlow', () => ({disposeActiveAuthFlow}));

describe('authenticated application handoff', () => {
  beforeEach(() => {
    document.body.innerHTML = '<main id="page-chats" style="display: none"></main>';
    document.body.className = 'has-auth-pages';
    vi.clearAllMocks();
  });

  it('persists authorization, starts dialogs, reveals chat, and disposes auth once', async() => {
    const persistSignedInState = vi.fn().mockResolvedValue(undefined);
    const start = vi.fn();
    const scheduleAuthDisposal = vi.fn((callback) => callback());
    const {bootstrapIm, setBootstrapImTestServices} = await import('@/pages/bootstrapIm');

    setBootstrapImTestServices({
      persistSignedInState,
      loadDialogsManager: vi.fn().mockResolvedValue({start}),
      loadFonts: vi.fn().mockResolvedValue(undefined),
      loadRecorder: vi.fn().mockResolvedValue(null),
      loadVideoFrameCallback: vi.fn().mockResolvedValue(undefined),
      scheduleAuthDisposal
    });

    await bootstrapIm();
    await bootstrapIm();

    expect(persistSignedInState).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
    expect(blurActiveElement).toHaveBeenCalledOnce();
    expect(document.getElementById('page-chats').style.display).toBe('');
    expect(document.body.classList.contains('has-auth-pages')).toBe(false);
    expect(scheduleAuthDisposal).toHaveBeenCalledOnce();
    expect(disposeActiveAuthFlow).toHaveBeenCalledOnce();
  });

  it('keeps auth mounted until the dialogs handoff completes for module-shaped loaders', async() => {
    const persistSignedInState = vi.fn().mockResolvedValue(undefined);
    const start = vi.fn();
    let dispose;
    const {bootstrapIm, setBootstrapImTestServices} = await import('@/pages/bootstrapIm');

    setBootstrapImTestServices({
      persistSignedInState,
      loadDialogsManager: vi.fn().mockResolvedValue({default: {start}}),
      loadFonts: vi.fn().mockResolvedValue(undefined),
      loadRecorder: vi.fn().mockResolvedValue(null),
      loadVideoFrameCallback: vi.fn().mockResolvedValue(undefined),
      scheduleAuthDisposal: vi.fn((callback) => {
        dispose = callback;
      })
    });

    await bootstrapIm();

    expect(start).toHaveBeenCalledOnce();
    expect(dispose).toBeTypeOf('function');
    expect(disposeActiveAuthFlow).not.toHaveBeenCalled();

    dispose();

    expect(disposeActiveAuthFlow).toHaveBeenCalledOnce();
  });

  it('shares test services across hot-reloaded module copies', async() => {
    const loadDialogsManager = vi.fn().mockResolvedValue({start: vi.fn()});
    const {setBootstrapImTestServices} = await import('@/pages/bootstrapIm');
    const hotReloadedModule = await import('@/pages/bootstrapIm?hmr=1');

    setBootstrapImTestServices({
      loadDialogsManager,
      loadFonts: vi.fn().mockResolvedValue(undefined),
      loadRecorder: vi.fn().mockResolvedValue(null),
      loadVideoFrameCallback: vi.fn().mockResolvedValue(undefined),
      persistSignedInState: vi.fn().mockResolvedValue(undefined),
      scheduleAuthDisposal: vi.fn()
    });

    await hotReloadedModule.bootstrapIm();

    expect(loadDialogsManager).toHaveBeenCalledOnce();
  });
});
