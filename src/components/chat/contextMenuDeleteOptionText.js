import {RemainingTime} from '@components/remainingTime';
import Icon from '@components/icon';
import {i18n} from '@lib/langPack';
import styles from './contextMenuDeleteOptionText.module.scss';

const TAG_NAME = 'context-menu-delete-option-text';

export class ContextMenuDeleteOptionText extends HTMLElement {
  constructor() {
    super();
    this.props = {};
  }

  feedProps(props) {
    this.props = {...this.props, ...props};
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  disconnectedCallback() {
    this.timeElement?.destroy?.();
    this.timeElement = undefined;
  }

  render() {
    this.timeElement?.destroy?.();
    this.timeElement = undefined;
    this.classList.add(styles.Container);
    this.replaceChildren();
    const {dateTimestamp, ttlPeriod} = this.props;
    if(!ttlPeriod) {
      this.append(i18n('Delete'));
      return;
    }
    this.append(i18n('Delete'));
    const subtitle = document.createElement('div');
    subtitle.classList.add(styles.Subtitle);
    subtitle.append(Icon('fire', styles.Icon));
    this.timeElement = RemainingTime({
      finishTimestamp: dateTimestamp + ttlPeriod,
      children: time => i18n('AutoDeletesIn', [time()])
    });
    subtitle.append(this.timeElement);
    this.append(subtitle);
  }
}

if(!customElements.get(TAG_NAME)) {
  customElements.define(TAG_NAME, ContextMenuDeleteOptionText);
}
