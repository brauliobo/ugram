import mountChatComposerControls from './composerControlsVue';

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return {promise, reject, resolve};
}

export function mountChatComposerE2eHarness() {
  const shell = document.createElement('section');
  shell.classList.add('chat-input', 'rows-wrapper', 'chat-composer-smoke');
  shell.dataset.testid = 'chat-composer-harness';
  shell.style.cssText = 'position:fixed;z-index:10000;inset-inline:0;bottom:24px;width:calc(100% - 32px);max-width:720px;margin-inline:auto;box-sizing:border-box;background:var(--surface-color,#fff);border-radius:12px;';
  const disposedEffects = new Map();
  const effectGates = new Map();
  const effectRenderPromises = new Map();
  let aiEditorActivations = 0;
  let aiEditorDeferred;
  let controlsMounted = true;
  const controls = mountChatComposerControls({
    showEmoji: true,
    noRipple: true,
    renderSelectedEffect: (effect, middleware) => {
      const renderPromise = (async() => {
        await effectGates.get(effect)?.promise;
        const element = document.createElement('span');
        element.dataset.testid = 'chat-composer-selected-effect-content';
        element.textContent = effect;
        middleware.onClean(() => disposedEffects.set(effect, (disposedEffects.get(effect) || 0) + 1));
        return element;
      })();
      effectRenderPromises.set(effect, renderPromise);
      return renderPromise;
    }
  });
  const inputContainer = document.createElement('div');
  inputContainer.classList.add('input-message-container');
  const input = document.createElement('div');
  input.classList.add('input-message-input');
  input.contentEditable = 'true';
  input.dataset.testid = 'chat-composer-input';
  input.setAttribute('role', 'textbox');
  input.setAttribute('aria-label', 'Message');
  inputContainer.append(input);
  controls.configureAiEditor({
    container: inputContainer,
    onClick: () => {
      aiEditorActivations++;
      status.textContent = 'ai-editor-opened';
      return aiEditorDeferred?.promise;
    }
  });
  controls.content.append(inputContainer);
  const responsiveTarget = document.createElement('div');
  responsiveTarget.dataset.testid = 'chat-composer-responsive-target';
  controls.setResponsiveTarget(responsiveTarget);
  shell.append(controls.host);
  shell.append(responsiveTarget);
  document.body.append(shell);

  const status = document.createElement('output');
  status.dataset.testid = 'chat-composer-status';
  status.style.cssText = 'position:fixed;z-index:10000;inset-inline-start:16px;top:16px;';
  document.body.append(status);

  input.addEventListener('input', () => {
    controls.setSendMode(input.textContent ? 'send' : 'record');
    controls.setAiEditorState({messageCount: input.textContent ? 1 : 0, containerInited: true});
  });
  controls.send.addEventListener('click', () => {
    status.textContent = controls.send.dataset.mode === 'send' ? `sent:${input.textContent}` : 'record';
  });
  controls.emoji.addEventListener('click', () => {
    const open = controls.emoji.getAttribute('aria-expanded') !== 'true';
    controls.setEmojiOpen(open);
    status.textContent = open ? 'emoji-open' : 'emoji-closed';
  });
  controls.attach.addEventListener('click', () => {
    controls.setAttachmentState({
      isLoading: true,
      loadingProgress: 0.4,
      onCancel: () => {
        controls.setAttachmentState({isLoading: false, loadingProgress: undefined, onCancel: undefined});
        status.textContent = 'attachment-cancelled';
      }
    });
  });

  window.__chatComposerSmoke = {
    deferAiEditor() {
      aiEditorDeferred = createDeferred();
    },
    deferEffect(effect) {
      effectGates.set(effect, createDeferred());
    },
    getAiEditorActivations: () => aiEditorActivations,
    setDisabled: controls.setDisabledState,
    setEffect: controls.setSelectedEffect,
    setInputHeight(height) {
      inputContainer.style.height = `${height}px`;
    },
    getDisposedEffects: (effect) => effect ? disposedEffects.get(effect) || 0 :
      [...disposedEffects.values()].reduce((total, count) => total + count, 0),
    hasEffectRender: (effect) => effectRenderPromises.has(effect),
    rejectAiEditor() {
      const deferred = aiEditorDeferred;
      aiEditorDeferred = undefined;
      deferred.reject(new Error('AI editor test rejection'));
    },
    resolveAiEditor() {
      const deferred = aiEditorDeferred;
      aiEditorDeferred = undefined;
      deferred.resolve();
    },
    resolveEffect(effect) {
      effectGates.get(effect).resolve();
    },
    resolveEffectThenChange(effect, nextEffect) {
      effectRenderPromises.get(effect).then(() => controls.setSelectedEffect(nextEffect));
      effectGates.get(effect).resolve();
    },
    setDirection(direction) {
      document.documentElement.dir = direction;
      document.documentElement.classList.toggle('is-rtl', direction === 'rtl');
    },
    unmountControls() {
      controls.unmount();
      controlsMounted = false;
    }
  };

  return () => {
    delete window.__chatComposerSmoke;
    if(controlsMounted) {
      controls.unmount();
    }
    shell.remove();
    status.remove();
  };
}
