import {i18n} from '@lib/langPack';
import showTooltip from '@components/tooltip';
import styles from '@components/chat/priceChangedInterceptor/priceChangedTooltip.module.scss';

export default function showPriceChangedTooltip({chat, starsAmount, onResend}) {
  const resend = document.createElement('button');
  resend.type = 'button';
  resend.dataset.testid = 'price-change-resend';
  resend.className = `btn ${styles.Button}`;
  resend.textContent = '';
  resend.append(i18n('Resend'));
  resend.addEventListener('click', onResend);
  return showTooltip({
    element: chat.bubbles.container,
    container: chat.bubbles.container,
    mountOn: chat.bubbles.container,
    relative: true,
    vertical: 'top',
    textElement: i18n('PaidMessages.PriceChanged', [i18n('Stars', [starsAmount])]),
    rightElement: resend,
    class: styles.Tooltip,
    icon: 'sendingerror'
  });
}
