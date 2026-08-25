import Button from '@components/button';
import {monthsLocalized} from '@helpers/date';
import liteMode from '@helpers/liteMode';
import {i18n} from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import showBirthdayPopup, {saveMyBirthday} from '@components/popups/birthday';
import styles from '@components/chat/bubbles/suggestBirthday.module.scss';

function createDateColumn(labelKey, value) {
  const column = document.createElement('div');
  column.className = styles.col;
  const label = document.createElement('span');
  label.className = styles.label;
  label.append(i18n(labelKey));
  column.append(label, String(value));
  return column;
}

export function createSuggestBirthdayBubble(options) {
  const container = document.createElement('div');
  container.className = styles.wrap;
  const cake = document.createElement('div');
  cake.className = styles.cake;
  cake.style.setProperty('--size', '96px');
  const loadCake = () => {
    if(!options.middleware()) return;
    if(!cake.isConnected) {
      requestAnimationFrame(loadCake);
      return;
    }
    void lottieLoader.loadAnimationAsAsset({
      autoplay: liteMode.isAvailable('stickers_chat'),
      container: cake,
      group: 'none',
      height: 96,
      loop: false,
      middleware: options.middleware,
      width: 96
    }, 'Cake');
  };
  requestAnimationFrame(loadCake);
  container.append(cake, options.title);

  const content = document.createElement('div');
  content.className = styles.content;
  content.append(
    createDateColumn('BirthdayPopup.Day', options.birthday.day),
    createDateColumn('BirthdayPopup.Month', monthsLocalized[options.birthday.month - 1])
  );
  if(options.birthday.year) {
    content.append(createDateColumn('BirthdayPopup.Year', options.birthday.year));
  }
  container.append(content);

  if(!options.outgoing) {
    const button = Button('bubble-service-button');
    button.append(i18n('BirthdaySuggestView'));
    const onClick = () => showBirthdayPopup({
      fromSuggestion: true,
      initialDate: options.birthday,
      onSave: saveMyBirthday
    });
    button.addEventListener('click', onClick);
    options.middleware.onClean(() => button.removeEventListener('click', onClick));
    container.append(button);
  }

  return container;
}
