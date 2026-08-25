import formatDuration from '@helpers/formatDuration';
import toHHMMSS from '@helpers/string/toHHMMSS';
import {wrapFormattedDuration} from './wrappers/wrapDuration';

const hourInSeconds = 60 * 60;
const minuteInSeconds = 60;
const updateTimerFrom = hourInSeconds + minuteInSeconds;

function formatRemaining(seconds) {
  return seconds < hourInSeconds ? toHHMMSS(seconds) : wrapFormattedDuration(formatDuration(seconds, 1));
}

export const RemainingTime = (props = {}) => {
  const element = document.createElement('span');
  const render = () => {
    const remaining = Math.max(0, props.finishTimestamp - Math.floor(Date.now() / 1000));
    element.replaceChildren();
    const value = props.children?.(() => formatRemaining(remaining));
    if(value instanceof Node) {
      element.append(value);
    } else {
      element.textContent = String(value ?? formatRemaining(remaining));
    }
    return remaining;
  };
  let timer;
  const tick = () => {
    const remaining = render();
    if(remaining > 0 && remaining < updateTimerFrom) {
      timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    }
  };
  tick();
  element.destroy = () => clearTimeout(timer);
  return element;
};
