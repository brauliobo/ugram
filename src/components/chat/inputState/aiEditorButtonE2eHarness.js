import mountAiEditorButton from './aiEditorButtonVue';

export function mountAiEditorButtonE2eHarness() {
  const shell = document.createElement('section');
  shell.classList.add('chat-input');
  shell.style.cssText = 'position:fixed;z-index:10000;inset:0;display:grid;place-items:center;';
  const container = document.createElement('div');
  container.classList.add('simple-message-input-container');
  container.dataset.testid = 'input-field-message-shell';
  container.style.cssText = 'width:320px;height:99px;margin:0;overflow:visible;';
  const inputFieldContainer = document.createElement('div');
  inputFieldContainer.classList.add('input-message-container', 'simple-message-input-inputs');
  inputFieldContainer.dataset.testid = 'input-field-message-input-container';
  inputFieldContainer.style.cssText = 'width:100%;height:99px;';
  const input = document.createElement('div');
  input.contentEditable = 'true';
  input.dataset.testid = 'input-field-message-input';
  input.setAttribute('role', 'textbox');
  input.setAttribute('aria-label', 'Message');
  inputFieldContainer.append(input);
  const host = document.createElement('span');
  host.classList.add('simple-message-input-ai-vue-host');
  container.append(inputFieldContainer, host);
  shell.append(container);
  document.body.append(shell);

  const status = document.createElement('output');
  status.dataset.testid = 'input-field-message-ai-status';
  status.style.cssText = 'position:fixed;z-index:10001;inset-inline-start:16px;top:16px;';
  document.body.append(status);

  const inputField = {input};
  const instance = {chat: {peerId: 123}};
  let openCount = 0;
  const mounted = mountAiEditorButton({
    target: host,
    class: 'simple-message-input-ai-button',
    instance,
    container: inputFieldContainer,
    canSend: false,
    inputField,
    openComposerAiEditor(options) {
      openCount++;
      status.dataset.contract = String(
        options.instance === instance &&
        options.inputField === inputField &&
        options.canSend === false
      );
      options.onApply({
        text: 'Polished text',
        entities: [{_: 'messageEntityBold', offset: 0, length: 8}]
      });
    },
    onApply(text) {
      status.textContent = JSON.stringify(text);
    },
    shouldShowFromHeight: 100
  });

  window.__inputFieldMessageAiSmoke = {
    destroy: mounted.destroy,
    getOpenCount: () => openCount,
    setDirection(direction) {
      document.documentElement.dir = direction;
      document.documentElement.classList.toggle('is-rtl', direction === 'rtl');
    },
    setForceHidden(forceHidden) {
      mounted.controller.setVisibility({forceHidden});
    },
    setHeight(height) {
      inputFieldContainer.style.height = `${height}px`;
      container.style.height = `${height}px`;
    },
    setThreshold(shouldShowFromHeight) {
      mounted.controller.setVisibility({shouldShowFromHeight});
    }
  };

  return () => {
    delete window.__inputFieldMessageAiSmoke;
    mounted.destroy();
    shell.remove();
    status.remove();
  };
}
