import Button from '@components/buttonTsx';
import LottieAnimation from '@components/lottieAnimation';
import ripple from '@components/ripple';
import styles from '@components/emptySearchPlaceholder/styles.module.scss';
import lottieLoader from '@lib/lottie/lottieLoader';
import {i18n} from '@lib/langPack';

const TAG_NAME = 'empty-search-placeholder';

class EmptySearchPlaceholder extends HTMLElement {
  constructor() {
    super();
    this.props = new Proxy({}, {
      set: (target, key, value) => {
        target[key] = value;
        this.render();
        return true;
      }
    });
    this.animation = undefined;
    this.action = undefined;
  }

  feedProps(props) {
    Object.assign(this.props, props);
    return this;
  }

  connectedCallback() {
    this.render();
  }

  disconnectedCallback() {
    this.animation?.dispose?.();
    this.animation = undefined;
    this.action = undefined;
  }

  render() {
    if(!this.isConnected && !this.parentNode) return;
    this.animation?.dispose?.();
    this.animation = undefined;
    this.action = undefined;
    this.classList.add(styles.Container);
    this.replaceChildren();

    this.animation = LottieAnimation({
      class: styles.LottieAnimation,
      size: 156,
      lottieLoader,
      restartOnClick: true,
      name: 'UtyanSearch'
    });
    this.append(this.animation);

    const noResults = document.createElement('div');
    noResults.className = styles.NoResults;
    const title = document.createElement('div');
    title.className = styles.NoResultsTitle;
    title.append(i18n('NoResultsTitle'));
    const subtitle = document.createElement('div');
    subtitle.className = styles.NoResultsSubtitle;
    subtitle.append(i18n('NoResultsSubtitle'));
    noResults.append(title, subtitle);
    this.append(noResults);

    if(this.props.onAllChats) {
      this.action = Button({
        as: 'button',
        class: `btn primary ${styles.ActionButton}`,
        children: i18n('SearchInAllChats'),
        noRipple: true,
        onClick: this.props.onAllChats
      });
      ripple(this.action);
      this.append(this.action);
    }
  }
}

if(!customElements.get(TAG_NAME)) customElements.define(TAG_NAME, EmptySearchPlaceholder);

export default EmptySearchPlaceholder;
