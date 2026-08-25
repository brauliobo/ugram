import {formatFullSentTime} from '@helpers/date';
import {i18n} from '@lib/langPack';
import Icon from '@components/icon';
import showDatePickerPopup from '@components/popups/datePicker';
import {PUBLISH_MIN_DELAY_MINUTES} from '@components/chat/suggestPostPopup/model';
import styles from '@components/simpleFormField/styles.module.scss';
import commonStyles from '@components/chat/suggestPostPopup/commonStyles.module.scss';

export function createPublishTimeField({noTimeLangKey, onChange}) {
  const element = document.createElement('div');
  const borderThin = document.createElement('div');
  const borderThick = document.createElement('div');
  const input = document.createElement('div');
  const label = document.createElement('div');
  const side = document.createElement('div');
  let value;
  element.className = `${styles.Container} ${styles.clickable} ${styles.fixedHeight} ${styles.hoverEnabled}`;
  borderThin.className = styles.BorderThin;
  borderThick.className = styles.BorderThick;
  input.className = styles.InputStub;
  label.className = `${styles.Label} ${styles.active}`;
  label.append(i18n('SuggestedPosts.PublishingTime.Label'));
  side.className = `${styles.SideContent} ${styles.last}`;
  element.append(borderThin, borderThick, input, label, side);
  const update = (nextValue) => {
    value = nextValue;
    input.replaceChildren(value ? formatFullSentTime(value) : i18n(noTimeLangKey));
    side.replaceChildren();
    element.classList.toggle(styles.withEndButtonIcon, !!value);
    if(value) {
      const clear = document.createElement('button');
      clear.className = 'btn-icon';
      clear.type = 'button';
      clear.tabIndex = -1;
      clear.append(Icon('cross'));
      clear.addEventListener('click', (event) => {
        event.stopPropagation();
        update(undefined);
        onChange(undefined);
      });
      side.append(clear);
    }
    else {
      side.append(Icon('down', commonStyles.Icon));
    }
  };
  element.addEventListener('click', () => {
    const minTimeDate = new Date();
    minTimeDate.setMinutes(minTimeDate.getMinutes() + PUBLISH_MIN_DELAY_MINUTES);
    const minDate = new Date(minTimeDate);
    minDate.setHours(0, 0, 0, 0);
    showDatePickerPopup({
      initDate: new Date(minTimeDate),
      minDate,
      minTimeDate,
      onPick: (timestamp) => {
        update(timestamp);
        onChange(timestamp);
      },
      withTime: true
    });
  });
  update(undefined);
  return {element, update};
}
