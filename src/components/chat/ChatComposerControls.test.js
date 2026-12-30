import {createApp, nextTick, vaporInteropPlugin} from 'vue';

vi.mock('@components/icon', () => ({getIconContent: (name) => name}));
vi.mock('@components/resizeObserver', () => ({
  observeResize: vi.fn((element, callback) => {
    callback({contentRect: {height: 80}, target: element});
    return vi.fn();
  })
}));
vi.mock('@lib/langPack', () => ({
  default: {
    format: (key) => key,
    subscribe: () => vi.fn()
  }
}));

import ChatComposerControls from './ChatComposerControls.vue';

function createDeferred() {
  let reject;
  let resolve;
  const promise = new Promise((promiseResolve, promiseReject) => {
    reject = promiseReject;
    resolve = promiseResolve;
  });
  return {promise, reject, resolve};
}

function createEffectRenderer(gates = new Map()) {
  const disposed = new Map();
  const renderPromises = new Map();
  return {
    disposed,
    renderPromises,
    render(effect, middleware) {
      const renderPromise = (async() => {
        await gates.get(effect)?.promise;
        const element = document.createElement('span');
        element.textContent = effect;
        middleware.onClean(() => disposed.set(effect, (disposed.get(effect) || 0) + 1));
        return element;
      })();
      renderPromises.set(effect, renderPromise);
      return renderPromise;
    }
  };
}

async function mountControls(renderSelectedEffect = async() => undefined) {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp(ChatComposerControls, {renderSelectedEffect, showEmoji: true});
  app.use(vaporInteropPlugin);
  const errorHandler = vi.fn();
  app.config.errorHandler = errorHandler;
  const instance = app.mount(host);
  await nextTick();
  return {app, errorHandler, host, instance};
}

async function flushComposer() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('ChatComposerControls async ownership', () => {
  test('disposes a deferred selected effect after the effect changes', async() => {
    const oldGate = createDeferred();
    const renderer = createEffectRenderer(new Map([['old-effect', oldGate]]));
    const mounted = await mountControls(renderer.render);

    mounted.instance.setSelectedEffect('old-effect');
    await nextTick();
    mounted.instance.setSelectedEffect('new-effect');
    await flushComposer();
    oldGate.resolve();
    await flushComposer();

    expect(mounted.host.querySelector('[data-testid="chat-composer-selected-effect"]')?.textContent)
      .toBe('new-effect');
    expect(renderer.disposed.get('old-effect')).toBe(1);
    expect(renderer.disposed.get('new-effect')).toBeUndefined();

    mounted.app.unmount();
    mounted.host.remove();
  });

  test('does not let a pre-nextTick selected effect replace its successor', async() => {
    const oldGate = createDeferred();
    const renderer = createEffectRenderer(new Map([['old-effect', oldGate]]));
    const mounted = await mountControls(renderer.render);

    mounted.instance.setSelectedEffect('old-effect');
    await nextTick();
    renderer.renderPromises.get('old-effect').then(() => mounted.instance.setSelectedEffect('new-effect'));
    oldGate.resolve();
    await renderer.renderPromises.get('old-effect');
    await flushComposer();

    expect(mounted.host.querySelector('[data-testid="chat-composer-selected-effect"]')?.textContent)
      .toBe('new-effect');
    expect(renderer.disposed.get('old-effect')).toBe(1);
    expect(renderer.disposed.get('new-effect')).toBeUndefined();

    mounted.app.unmount();
    mounted.host.remove();
  });

  test('mounts replacement selected effect before disposing the previous effect', async() => {
    const events = [];
    let containerEl;
    const renderSelectedEffect = async(effect, middleware) => {
      const element = document.createElement('span');
      element.textContent = effect;
      middleware.onClean(() => {
        events.push(`dispose:${effect}:dom=${containerEl?.textContent}`);
      });
      return element;
    };
    const mounted = await mountControls(renderSelectedEffect);
    containerEl = mounted.host.querySelector('[data-testid="chat-composer-selected-effect"]');

    mounted.instance.setSelectedEffect('effect-a');
    await flushComposer();
    expect(containerEl.textContent).toBe('effect-a');

    mounted.instance.setSelectedEffect('effect-b');
    await flushComposer();
    expect(containerEl.textContent).toBe('effect-b');
    expect(events).toEqual(['dispose:effect-a:dom=effect-b']);

    mounted.app.unmount();
    mounted.host.remove();
  });

  test('disposes a deferred selected effect after unmount', async() => {
    const oldGate = createDeferred();
    const renderer = createEffectRenderer(new Map([['old-effect', oldGate]]));
    const mounted = await mountControls(renderer.render);

    mounted.instance.setSelectedEffect('old-effect');
    await nextTick();
    mounted.app.unmount();
    oldGate.resolve();
    await flushComposer();

    expect(mounted.host.querySelector('[data-testid="chat-composer-selected-effect"]')).toBeNull();
    expect(renderer.disposed.get('old-effect')).toBe(1);
    mounted.host.remove();
  });

  test('locks repeated AI activation and unlocks after resolve or rejection', async() => {
    const mounted = await mountControls();
    const container = document.createElement('div');
    let activation = createDeferred();
    const onClick = vi.fn(() => activation.promise);
    mounted.instance.configureAiEditor({container, onClick});
    mounted.instance.setAiEditorState({containerInited: true, messageCount: 1});
    await nextTick();
    const button = mounted.host.querySelector('[data-testid="chat-composer-ai-editor"]');

    button.click();
    button.click();
    await nextTick();
    expect(onClick).toHaveBeenCalledOnce();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-disabled')).toBe('true');

    activation.resolve();
    await flushComposer();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('false');

    activation = createDeferred();
    button.click();
    await nextTick();
    const rejection = new Error('AI editor rejected');
    activation.reject(rejection);
    await flushComposer();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('false');
    expect(mounted.errorHandler).toHaveBeenCalledWith(rejection, expect.anything(), expect.anything());

    mounted.app.unmount();
    mounted.host.remove();
  });
});
