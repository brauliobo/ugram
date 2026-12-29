import {avatarNew} from '@components/avatarNew';

const CLASS_NAME = 'stacked-avatars';
const AVATAR_CLASS_NAME = CLASS_NAME + '-avatar';
const AVATAR_CONTAINER_CLASS_NAME = AVATAR_CLASS_NAME + '-container';

export default class StackedAvatars {
  constructor(options) {
    this.lazyLoadQueue = options.lazyLoadQueue;
    this.avatarSize = options.avatarSize;
    this.middlewareHelper = options.middleware.create();
    this.container = document.createElement('div');
    this.container.classList.add(CLASS_NAME);
    this.container.style.setProperty('--avatar-size', options.avatarSize + 'px');
  }

  /**
   * MACOS, ANDROID - без реверса
   * WINDOWS DESKTOP - реверс
   * все приложения накладывают аватарку первую на вторую, а в макете зато вторая на первую, ЛОЛ!
   */
  render(peerIds, loadPromises = []) {
    const normalizedPeerIds = peerIds.slice().reverse().slice(-3);
    const existingByPeerId = new Map();
    for(const el of Array.from(this.container.children)) {
      const list = existingByPeerId.get(el.peerId);
      if(list) {
        list.push(el);
      } else {
        existingByPeerId.set(el.peerId, [el]);
      }
    }
    const hadExisting = this.container.childElementCount > 0;
    const nextContainers = normalizedPeerIds.map((peerId, idx) => {
      const reusableList = existingByPeerId.get(peerId);
      let avatarContainer = reusableList?.shift();
      if(avatarContainer) {
        loadPromises?.push(avatarContainer.avatarElem.readyThumbPromise);
      } else {
        avatarContainer = document.createElement('div');
        avatarContainer.classList.add(AVATAR_CONTAINER_CLASS_NAME);
        avatarContainer.middlewareHelper = this.middlewareHelper.get().create();
        avatarContainer.peerId = peerId;
        const avatarElem = avatarNew({
          middleware: avatarContainer.middlewareHelper.get(),
          size: this.avatarSize,
          isDialog: false,
          lazyLoadQueue: this.lazyLoadQueue,
          noFadeIn: hadExisting,
          peerId
        });
        avatarElem.node.classList.add(AVATAR_CLASS_NAME);
        avatarContainer.avatarElem = avatarElem;
        loadPromises?.push(avatarElem.readyThumbPromise);
        avatarContainer.replaceChildren(avatarElem.node);
      }
      avatarContainer.classList.toggle('is-first', idx === 0);
      avatarContainer.classList.toggle('is-last', idx === normalizedPeerIds.length - 1);
      return avatarContainer;
    });
    for(const remaining of existingByPeerId.values()) {
      for(const el of remaining) {
        el.middlewareHelper.destroy();
        el.remove();
      }
    }
    nextContainers.forEach((el, idx) => {
      const currentAtIdx = this.container.children[idx];
      if(currentAtIdx !== el) {
        this.container.insertBefore(el, currentAtIdx || null);
      }
    });
    return Promise.all(loadPromises);
  }
}
