import ButtonMenuToggle from '@components/buttonMenuToggle';
import styles from '@components/chatTypeMenu/styles.module.scss';
import {i18n} from '@lib/langPack';

const TAG_NAME = 'chat-type-menu';
const langKeyMap = {
  all: 'AllChats',
  users: 'UsersOnly',
  groups: 'GroupsOnly',
  channels: 'ChannelsOnly'
};
const keys = Object.keys(langKeyMap);

function createProps(owner) {
  const values = {};
  return new Proxy(values, {
    set(target, key, value) {
      target[key] = value;
      owner.update();
      return true;
    }
  });
}

class ChatTypeMenu extends HTMLElement {
  constructor() {
    super();
    this.props = createProps(this);
    this.options = keys.map((key) => ({
      id: key,
      emptyIcon: true,
      text: langKeyMap[key],
      onClick: () => {
        this.props.selected = key;
        this.props.onChange?.(key);
      }
    }));
    this.button = document.createElement('span');
    this.button.className = `primary checkable-button-menu ${styles.ButtonMenu}`;
    this.menu = ButtonMenuToggle({
      container: this.button,
      buttons: this.options,
      direction: 'bottom-left',
      onOpen: (_, element) => {
        element.style.bottom = 'unset';
      }
    });
  }

  feedProps(props) {
    Object.assign(this.props, props);
    return this;
  }

  select(value) {
    this.options.find((option) => option.id === value)?.onClick();
  }

  connectedCallback() {
    if(!this.contains(this.menu)) this.append(this.menu);
    this.update();
  }

  disconnectedCallback() {
    this.menu?.remove();
  }

  update() {
    if(!this.button) return;
    const selected = this.props.selected || 'all';
    const langKey = langKeyMap[selected] || langKeyMap.all;
    const label = this.props.labelFor?.(selected, langKey);
    this.button.replaceChildren(label === undefined ? i18n(langKey) : document.createTextNode(label));
    this.button.classList.toggle(styles.hidden, !!this.props.hidden);
    this.options.forEach((option) => {
      option.icon = option.id === selected ? 'check' : undefined;
    });
  }
}

if(!customElements.get(TAG_NAME)) customElements.define(TAG_NAME, ChatTypeMenu);

export default ChatTypeMenu;
