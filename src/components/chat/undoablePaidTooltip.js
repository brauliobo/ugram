import {SEND_PAID_WITH_STARS_DELAY} from '@appManagers/constants';
import I18n, {i18n} from '@lib/langPack';
import eachSecond from '@helpers/eachSecond';
import {animate} from '@helpers/animation';
import {AnimatedCounter} from '@components/animatedCounter';
import showChatToast from '@components/chat/chatToast';

export const paidReactionLangKeys = {
  titleKey: 'PaidReaction.Sent',
  subtitleKey: 'StarsSentText'
};

export const paidMessagesLangKeys = {
  titleKey: 'PaidMessages.MessagesSent',
  subtitleKey: 'PaidMessages.YouPaidForMessages'
};

function createUndoElement({onUndo, countdown, progress, circumference}) {
  const undo = document.createElement('span');
  undo.className = 'tooltip-undo';
  undo.addEventListener('click', () => void onUndo());
  undo.append(i18n('Undo'));

  const timer = document.createElement('span');
  timer.className = 'tooltip-undo-timer';
  const size = 24;
  const radius = 10;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('tooltip-undo-timer-svg');
  svg.setAttribute('width', `${size}px`);
  svg.setAttribute('height', `${size}px`);
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.classList.add('tooltip-undo-timer-circle');
  circle.setAttribute('cx', `${size / 2}`);
  circle.setAttribute('cy', `${size / 2}`);
  circle.setAttribute('r', `${radius}`);
  circle.setAttribute('transform', `rotate(-90, ${size / 2}, ${size / 2})`);
  circle.setAttribute('stroke-dasharray', `${progress()} ${circumference}`);
  svg.append(circle);
  const number = document.createElement('span');
  number.className = 'tooltip-undo-timer-number';
  number.append(countdown.container);
  timer.append(svg, number);
  undo.append(timer);
  return {element: undo, circle};
}

export default function showUndoablePaidTooltip(props) {
  const title = new I18n.IntlElement({key: props.titleKey});
  const subtitle = new I18n.IntlElement({key: props.subtitleKey});
  const countdown = new AnimatedCounter({reverse: false});
  const circumference = 10 * 2 * Math.PI;
  let cleaned = false;
  let hide = () => undefined;
  let disposeTimer;
  let circle;

  const update = () => {
    const sendTime = props.sendTime();
    if(!sendTime) {
      hide();
      return false;
    }
    title.compareAndUpdate({args: [props.titleCount()]});
    subtitle.compareAndUpdate({args: [props.subtitleCount()]});
    countdown.setCount((sendTime - Date.now()) / 1000 | 0);
    circle?.setAttribute('stroke-dasharray', `${(sendTime - Date.now()) / SEND_PAID_WITH_STARS_DELAY * circumference} ${circumference}`);
    return true;
  };

  const undo = createUndoElement({
    onUndo: props.onUndo,
    countdown,
    progress: () => 0,
    circumference
  });
  circle = undo.circle;
  const toast = showChatToast({
    animation: 'fade',
    closeOnPeerChange: false,
    class: `paid-reaction-tooltip${props.wider ? ' paid-reaction-tooltip--a-little-wider' : ''}`,
    title: title.element,
    textElement: subtitle.element,
    rightElement: undo.element,
    icon: 'star',
    onHide: () => {
      if(cleaned) return;
      cleaned = true;
      disposeTimer?.();
      countdown.destroy();
    }
  });
  hide = toast.hide;
  update();
  disposeTimer = eachSecond(update);
  animate(() => {
    if(cleaned) return false;
    const progress = (props.sendTime() - Date.now()) / SEND_PAID_WITH_STARS_DELAY;
    circle.setAttribute('stroke-dasharray', `${progress * circumference} ${circumference}`);
    return true;
  });
  return toast;
}
