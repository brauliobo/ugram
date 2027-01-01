import backend from '@backend';
import OpeningHours from '@helpers/openingHours';
import Row from '@components/row';
import I18n, {i18n} from '@lib/langPack';
import {getWeekDays, ONE_DAY_MINUTES, ONE_WEEK_MINUTES} from '@helpers/date';
import rotateArray from '@helpers/array/rotate';
import classNames from '@helpers/string/classNames';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import ListenerSetter from '@helpers/listenerSetter';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';

const read = (value) => typeof value === 'function' ? value() : value;

export default function BusinessHours(props = {}) {
  let expanded = false;
  let is24x7 = false;
  let lastKey = '';
  let showInMyTimezone;
  let text = '';
  const switchElement = document.createElement('span');
  switchElement.className = 'business-hours-switch-time hide';
  const listenerSetter = new ListenerSetter();
  const row = new Row({
    title: true,
    titleRight: switchElement,
    subtitleLangKey: 'BusinessHoursProfile',
    subtitleRight: true,
    icon: 'sending',
    clickable: (event) => {
      if(findUpAsChild(event.target, switchElement)) {
        showInMyTimezone = !showInMyTimezone;
        update();
        expanded = true;
        updateContainerStyles();
        return;
      }
      if(!is24x7) {
        expanded = !expanded;
        updateContainerStyles();
      }
    },
    contextMenu: {
      buttons: [{
        icon: 'copy',
        text: 'Copy',
        onClick: () => {
          copyTextToClipboard(text);
          toastNew({langPackKey: 'BusinessHoursCopied'});
        }
      }]
    },
    listenerSetter
  });

  const getUtcOffset = (hours, timezones) => {
    const timezone = timezones?.find((entry) => entry.id === hours.timezoneId);
    return -new Date().getTimezoneOffset() - backend.model.peer.timezoneOffsetMinutes(timezone);
  };

  function updateContainerStyles() {
    const details = row.container.querySelector('.business-hours');
    const height = expanded && !is24x7 && details ? details.getBoundingClientRect().height : 0;
    row.container.style.paddingBottom = height ? `${10 + height}px` : '';
    row.container.classList.toggle('is-expanded', expanded);
  }

  function update() {
    const hours = read(props.hours);
    const timezones = read(props.timezones);
    if(!hours || !timezones) return;
    is24x7 = OpeningHours.is24x7(hours);
    const weeklyOpen = hours.weekly;
    const utcOffset = getUtcOffset(hours, timezones);
    const differentTimezone = !!utcOffset;
    if(!differentTimezone) showInMyTimezone = undefined;
    else if(showInMyTimezone === undefined) showInMyTimezone = false;
    switchElement.classList.toggle('hide', showInMyTimezone === undefined);
    switchElement.textContent = showInMyTimezone === undefined ? '' : i18n(showInMyTimezone ? 'BusinessHoursProfileSwitchMy' : 'BusinessHoursProfileSwitchLocal');
    const adaptedWeeklyOpen = OpeningHours.adaptWeeklyOpen(weeklyOpen, utcOffset);
    const {openNow, nowPeriodTime, nowWeekday} = OpeningHours.isOpenNow(adaptedWeeklyOpen);
    const formatDay = (day, index) => {
      if(OpeningHours.isFull(day)) return [I18n.format('BusinessHoursProfileOpen', true)];
      if(!index && !openNow && !expanded) {
        let opensPeriodTime = -1;
        for(const weekly of adaptedWeeklyOpen) {
          if(nowPeriodTime < weekly.startMinute) {
            opensPeriodTime = weekly.startMinute;
            break;
          }
        }
        if(opensPeriodTime === -1 && adaptedWeeklyOpen.length) opensPeriodTime = adaptedWeeklyOpen[0].startMinute;
        if(opensPeriodTime === -1) return [I18n.format('BusinessHoursProfileClose', true)];
        const diff = opensPeriodTime < nowPeriodTime ? opensPeriodTime + ONE_WEEK_MINUTES - nowPeriodTime : opensPeriodTime - nowPeriodTime;
        if(diff < 60) return [I18n.format('BusinessHoursProfileOpensInMinutes', true, [diff])];
        if(diff < ONE_DAY_MINUTES) return [I18n.format('BusinessHoursProfileOpensInHours', true, [Math.ceil(diff / 60)])];
        return [I18n.format('BusinessHoursProfileOpensInDays', true, [Math.ceil(diff / ONE_DAY_MINUTES)])];
      }
      const result = day.map((period) => period.toString());
      return result.length ? result : [I18n.format('BusinessHoursProfileClose', true)];
    };
    const formatDays = (days) => rotateArray(days, nowWeekday).map(formatDay);
    const local = formatDays(OpeningHours.getDaysHours(weeklyOpen));
    const mine = formatDays(OpeningHours.getDaysHours(adaptedWeeklyOpen));
    const days = showInMyTimezone ? mine : local;
    row.title.replaceChildren(i18n(openNow ? 'BusinessHoursProfileNowOpen' : 'BusinessHoursProfileNowClosed'));
    row.title.classList.toggle('green', openNow);
    row.title.classList.toggle('danger', !openNow);
    row.subtitleRight.textContent = is24x7 ? I18n.format('BusinessHoursProfileFullOpen', true) : days[0][0];
    const weekDays = rotateArray(getWeekDays(), nowWeekday);
    const key = days.map((day) => day.join('')).join('');
    if(is24x7 || key === lastKey) {
      updateContainerStyles();
      return;
    }
    lastKey = key;
    const details = document.createElement('div');
    details.className = 'business-hours';
    const textLines = [];
    days.forEach((day, index) => {
      const weekDay = weekDays[index];
      textLines.push(`${weekDay}: ${day.join(', ')}`);
      const periods = index === 0 ? day.slice(1) : day;
      periods.forEach((period, periodIndex) => {
        const line = document.createElement('div');
        line.className = 'business-hours-row';
        const dayElement = document.createElement('div');
        dayElement.className = 'business-hours-row-day';
        dayElement.textContent = index !== 0 && periodIndex === 0 ? weekDay : '';
        const timeElement = document.createElement('div');
        timeElement.className = 'business-hours-row-time';
        timeElement.textContent = period;
        line.append(dayElement, timeElement);
        details.append(line);
      });
    });
    text = rotateArray(textLines, -nowWeekday).join('\n');
    row.container.querySelector('.business-hours')?.remove();
    row.container.append(details);
    updateContainerStyles();
  }

  row.container.classList.add('business-hours-container');
  update();
  row.update = update;
  row.destroy = () => listenerSetter.removeAll();
  return row;
}
