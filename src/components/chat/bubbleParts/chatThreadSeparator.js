import clamp from '@helpers/number/clamp';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import styles from '@components/chat/bubbleParts/chatThreadSeparator.module.scss';

const PADDING = 2;
const SEPARATOR_HEIGHT = 30;
const LIMIT_SYMBOLS = 15;

function createIntersectorRoot(rootElement) {
  const entries = new Map();
  const renderStates = () => {
    const ordered = Array.from(entries.values()).sort((a, b) => a.index - b.index);
    ordered.forEach((current, index) => {
      const next = ordered[index + 1];
      current.state.hidden = !!next?.state.floating;
      current.render();
    });
  };
  const observer = new IntersectionObserver((observerEntries) => {
    observerEntries.forEach((entry) => {
      const current = entries.get(entry.target);
      if(!current)
        return;
      current.state.floating = entry.boundingClientRect.bottom < entry.rootBounds.top;
      const ordered = Array.from(entries.values()).sort((a, b) => a.index - b.index);
      const index = ordered.indexOf(current);
      const previous = ordered[index - 1];
      if(previous) {
        previous.state.nextIntersectionRatio = entry.boundingClientRect.bottom < entry.rootBounds.bottom ?
          entry.intersectionRatio : 1;
      }
    });
    renderStates();
  }, {
    root: rootElement,
    rootMargin: `-${2 * PADDING + 2 * SEPARATOR_HEIGHT}px 0px 0px 0px`,
    threshold: Array.from({length: SEPARATOR_HEIGHT + 1}, (_, index) => index / SEPARATOR_HEIGHT)
  });
  return {
    count: 0,
    destroy() {
      observer.disconnect();
      entries.clear();
    },
    observe(element, details) {
      entries.set(element, details);
      setTimeout(() => {
        if(entries.has(element))
          observer.observe(element);
      });
    },
    unobserve(element) {
      observer.unobserve(element);
      entries.delete(element);
      renderStates();
    }
  };
}

function setupChatThreadSeparator(element) {
  const serviceMessage = document.createElement('div');
  const floatingMessage = document.createElement('div');
  const left = document.createElement('div');
  const right = document.createElement('div');
  const serviceTitle = new PeerTitle();
  const floatingTitle = new PeerTitle();
  const state = {floating: false, hidden: false, nextIntersectionRatio: 1};
  let props = {};
  let intersectorRoot;
  let destroyed = false;
  let pausedEmoji = [];

  element.className = styles.Container;
  serviceMessage.className = styles.ServiceMsg;
  floatingMessage.className = `${styles.ServiceMsg} ${styles.floating}`;
  serviceTitle.element.classList.add(styles.PeerTitle);
  floatingTitle.element.classList.add(styles.PeerTitle);
  serviceMessage.append(serviceTitle.element, Icon('arrowhead', styles.ArrowIcon));
  floatingMessage.append(floatingTitle.element, Icon('arrowhead', styles.ArrowIcon));
  left.className = `${styles.Separator} ${styles.SeparatorLeft}`;
  right.className = `${styles.Separator} ${styles.SeparatorRight}`;
  element.append(serviceMessage, left, right);

  const onClick = () => {
    const isMonoforum = props.chat.isMonoforum;
    props.chat.appImManager.setPeer({
      peerId: isMonoforum ? props.chat.peerId : props.peerId,
      monoforumThreadId: isMonoforum ? props.peerId : undefined,
      threadId: props.threadId,
      lastMsgId: props.lastMsgId === props.threadId ? undefined : props.lastMsgId
    });
  };
  const render = () => {
    const scale = clamp(state.nextIntersectionRatio ?? 1, 0, 1);
    serviceMessage.classList.toggle(styles.hidden, state.floating);
    floatingMessage.classList.toggle(styles.hidden, !state.floating || state.hidden);
    floatingMessage.style.setProperty('--top', `${SEPARATOR_HEIGHT + 2 * PADDING}px`);
    floatingMessage.style.setProperty('--scale', scale);
    left.classList.toggle(styles.center, state.floating);
    right.classList.toggle(styles.center, state.floating);
    pausedEmoji.forEach((emoji) => emoji.play());
    pausedEmoji = scale < 1 ? Array.from(floatingTitle.element.querySelectorAll('custom-emoji-element')).filter((emoji) => !emoji.paused) : [];
    pausedEmoji.forEach((emoji) => emoji.pause());
  };
  const updateTitles = () => {
    const options = {
      limitSymbols: LIMIT_SYMBOLS,
      onlyFirstName: true,
      peerId: props.peerId,
      threadId: props.threadId,
      withIcons: !!props.threadId
    };
    void serviceTitle.update(options);
    void floatingTitle.update(options);
  };
  const destroy = () => {
    if(destroyed)
      return;
    destroyed = true;
    pausedEmoji.forEach((emoji) => emoji.play());
    intersectorRoot?.unobserve(serviceMessage);
    if(intersectorRoot && --intersectorRoot.count <= 0) {
      intersectorRoot.destroy();
      props.bubbles.separatorIntersectorRoot = undefined;
    }
    serviceMessage.removeEventListener('click', onClick);
    floatingMessage.removeEventListener('click', onClick);
    floatingMessage.remove();
  };
  const remove = element.remove.bind(element);
  element.remove = () => {
    destroy();
    remove();
  };
  element.feedProps = (nextProps) => {
    const first = !props.bubbles;
    const identityChanged = ('peerId' in nextProps && props.peerId !== nextProps.peerId) ||
      ('threadId' in nextProps && props.threadId !== nextProps.threadId);
    props = {...props, ...nextProps};
    if(first) {
      intersectorRoot = props.bubbles.separatorIntersectorRoot ?? (props.bubbles.separatorIntersectorRoot = createIntersectorRoot(props.bubbles.scrollable.container));
      intersectorRoot.count++;
      intersectorRoot.observe(serviceMessage, {index: props.index, render, state});
      props.bubbles.floatingSeparatorsContainer.append(floatingMessage);
      updateTitles();
    }
    else {
      if(identityChanged)
        updateTitles();
      intersectorRoot.unobserve(serviceMessage);
      intersectorRoot.observe(serviceMessage, {index: props.index, render, state});
    }
    render();
  };
  serviceMessage.addEventListener('click', onClick);
  floatingMessage.addEventListener('click', onClick);
  element.destroy = destroy;
  return element;
}

const TAG_NAME = 'chat-thread-separator-native';
class ChatThreadSeparatorElement extends HTMLElement {
  constructor() {
    super();
    setupChatThreadSeparator(this);
  }

  disconnectedCallback() {
    this.destroy();
  }
}

if(!customElements.get(TAG_NAME))
  customElements.define(TAG_NAME, ChatThreadSeparatorElement);

export default customElements.get(TAG_NAME);
