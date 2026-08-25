import {mountChatTopbarShell} from '@components/chat/topbarVue';
import {createTopbarShellModel} from '@components/chat/topbarShellModel';
import {mountTranslationPlate} from '@components/chat/translationPlateVue';

function createTranslationModel() {
  const state = {
    doNotTranslateLabel: 'Do not translate Spanish',
    enabled: false,
    hideLabel: 'Hide',
    premium: true,
    primaryLabel: 'Translate to English',
    translateMenuLabel: 'Translate to English',
    visible: true
  };
  return {
    addDoNotTranslate: async() => {},
    dispose() {},
    getState: () => state,
    hide: async() => {},
    selectLanguage: async() => {},
    setPeerId() {},
    subscribe(listener) {
      listener(state);
      return () => {};
    },
    toggleTranslation: async() => {}
  };
}

export function mountChatTopbarE2E() {
  const host = document.createElement('div');
  host.className = 'chat active topbar-e2e-host';
  document.body.append(host);
  const style = document.createElement('style');
  style.textContent = '.topbar-e2e-host{position:fixed;inset:0 0 auto;width:auto;height:192px;--chat-width:720px;--chat-topbar-height:48px}.topbar-e2e-host .topbar{display:block}.topbar-e2e-host .topbar-floating-plates{display:flex}';
  document.head.append(style);

  const state = {back: 0, profile: 0, search: 0, topic: 1};
  const model = createTopbarShellModel({
    activateBack: () => state.back++,
    activateProfile: () => state.profile++
  });
  const shell = mountChatTopbarShell({isPreview: false, model});
  host.append(shell.container);
  shell.container.classList.remove('hide');
  shell.title.textContent = 'E2E Forum';
  shell.subtitle.textContent = 'Topic 1';

  const avatar = document.createElement('span');
  avatar.className = 'avatar person-avatar';
  avatar.textContent = 'E';
  shell.person.prepend(avatar);

  const action = (name, label, onClick) => {
    const button = document.createElement('button');
    button.className = `btn-icon ${name}`;
    button.type = 'button';
    button.dataset.testid = `chat-topbar-${name}`;
    button.ariaLabel = label;
    button.addEventListener('click', onClick || (() => {}));
    return button;
  };
  shell.chatUtils.append(
    action('phone', 'Start voice call'),
    action('videochat', 'Start video chat'),
    action('search', 'Search', () => state.search++),
    action('more', 'More actions')
  );

  const pinned = document.createElement('button');
  pinned.type = 'button';
  pinned.className = 'pinned-container pinned-message';
  pinned.dataset.testid = 'chat-topbar-pinned';
  pinned.textContent = 'Pinned for topic 1';
  shell.floatingPlatesWrapper.prepend(pinned);
  shell.floatingPlatesWrapper.classList.remove('hide');

  const translation = mountTranslationPlate(createTranslationModel(), () => {});
  shell.floatingPlatesWrapper.append(translation.container);
  translation.setHidden(false);

  Object.assign(state, {
    destroy() {
      translation.destroy();
      shell.destroy();
      host.remove();
      style.remove();
      document.documentElement.removeAttribute('dir');
      delete window.__chatTopbarVueE2E;
    },
    setRtl(value) {
      document.documentElement.dir = value ? 'rtl' : 'ltr';
    },
    setTopic(topic) {
      state.topic = topic;
      shell.subtitle.textContent = `Topic ${topic}`;
      pinned.textContent = `Pinned for topic ${topic}`;
    }
  });
  window.__chatTopbarVueE2E = state;
  return state;
}
