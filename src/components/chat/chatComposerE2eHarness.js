import mountChatComposerControls from './composerControlsVue';

export function mountChatComposerE2eHarness() {
  const shell = document.createElement('section');
  shell.classList.add('chat-input', 'rows-wrapper', 'chat-composer-smoke');
  shell.dataset.testid = 'chat-composer-harness';
  shell.style.cssText = 'position:fixed;z-index:10000;inset-inline:0;bottom:24px;width:calc(100% - 32px);max-width:720px;margin-inline:auto;box-sizing:border-box;background:var(--surface-color,#fff);border-radius:12px;';
  const controls = mountChatComposerControls({showEmoji: true, noRipple: true});
  const inputContainer = document.createElement('div');
  inputContainer.classList.add('input-message-container');
  const input = document.createElement('div');
  input.classList.add('input-message-input');
  input.contentEditable = 'true';
  input.dataset.testid = 'chat-composer-input';
  input.setAttribute('role', 'textbox');
  input.setAttribute('aria-label', 'Message');
  inputContainer.append(input);
  controls.content.append(inputContainer);
  shell.append(controls.host);
  document.body.append(shell);

  const status = document.createElement('output');
  status.dataset.testid = 'chat-composer-status';
  status.style.cssText = 'position:fixed;z-index:10000;inset-inline-start:16px;top:16px;';
  document.body.append(status);

  input.addEventListener('input', () => controls.setSendMode(input.textContent ? 'send' : 'record'));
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
    setDisabled: controls.setDisabledState,
    setDirection(direction) {
      document.documentElement.dir = direction;
      document.documentElement.classList.toggle('is-rtl', direction === 'rtl');
    }
  };

  return () => {
    delete window.__chatComposerSmoke;
    controls.unmount();
    shell.remove();
    status.remove();
  };
}
