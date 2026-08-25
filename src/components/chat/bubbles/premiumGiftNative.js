import classNames from '@helpers/string/classNames';
import liteMode from '@helpers/liteMode';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapSticker from '@components/wrappers/sticker';
import styles from '@components/chat/bubbles/premiumGift.module.scss';
import stylesCommon from '@components/chat/bubbles/service.module.scss';

function appendValue(element, value) {
  if(value !== undefined && value !== null) element.append(value);
}

export function createPremiumGiftBubble(options) {
  const container = document.createElement('div');
  container.className = classNames(styles.bubble, stylesCommon.addon);

  if(options.sticker || options.assetName) {
    const media = document.createElement('div');
    media.className = styles.sticker;
    media.style.width = '160px';
    media.style.height = '160px';
    media.style.position = 'relative';
    container.append(media);

    if(options.sticker) {
      void wrapSticker({
        div: media,
        doc: options.sticker,
        height: 160,
        middleware: options.middleware,
        play: liteMode.isAvailable('stickers_chat'),
        width: 160
      }).then(result => result.render);
    }
    else {
      void lottieLoader.loadAnimationAsAsset({
        autoplay: liteMode.isAvailable('stickers_chat'),
        container: media,
        group: 'none',
        height: 160,
        loop: false,
        middleware: options.middleware,
        width: 160
      }, options.assetName);
    }
  }

  const title = document.createElement('span');
  title.className = 'text-bold';
  appendValue(title, options.title);
  const subtitle = document.createElement('span');
  subtitle.className = styles.subtitle;
  appendValue(subtitle, options.subtitle);
  container.append(title, subtitle);

  if(options.buttonText) {
    const button = document.createElement('button');
    button.className = 'bubble-service-button';
    button.type = 'button';
    appendValue(button, options.buttonText);
    button.addEventListener('click', options.buttonCallback);
    options.middleware.onClean(() => button.removeEventListener('click', options.buttonCallback));
    container.append(button);
  }

  return container;
}
