import I18n from '@lib/langPack';
import { ONE_DAY_MINUTES, ONE_WEEK_MINUTES, formatTime } from '@helpers/date';
import copy from '@helpers/object/copy';
class Period {
    // from 0 to 2 * 24 * 60
    constructor(start, end) {
        this.start = start;
        this.end = end;
    }
    toString() {
        return Period.timeToString(this.start) + ' - ' + Period.timeToString(this.end);
    }
    static timeToString(time, includeNextDay = true) {
        const min = time % 60;
        const hours = (time - min) / 60 % 24;
        const rightNow = new Date();
        rightNow.setHours(hours, min);
        const str = formatTime(rightNow).textContent;
        if (time > ONE_DAY_MINUTES && includeNextDay) {
            return I18n.format('BusinessHoursNextDay', true, [str]);
        }
        return str;
    }
}
class OpeningHours {
    // https://github.com/DrKLO/Telegram/blob/a906f12aaec2768969c77650a7e4b377baa6cf2a/TMessagesProj/src/main/java/org/telegram/ui/Business/OpeningHoursActivity.java#L201
    static adaptWeeklyOpen(hours, utcOffset) {
        const array = copy(hours);
        const array2 = new Array();
        for (let i = 0; i < array.length; ++i) {
            const weekly = array[i];
            let newWeekly = Object.assign({}, weekly);
            if (utcOffset !== 0) {
                const start = weekly.startMinute % ONE_DAY_MINUTES;
                const end = start + (weekly.endMinute - weekly.startMinute);
                if (start === 0 && (end === ONE_DAY_MINUTES || end === (ONE_DAY_MINUTES - 1))) {
                    newWeekly.startMinute = weekly.startMinute;
                    newWeekly.endMinute = weekly.endMinute;
                    array2.push(newWeekly);
                    continue;
                }
            }
            newWeekly.startMinute = weekly.startMinute + utcOffset;
            newWeekly.endMinute = weekly.endMinute + utcOffset;
            array2.push(newWeekly);
            if (newWeekly.startMinute < 0) {
                if (newWeekly.endMinute < 0) {
                    newWeekly.startMinute += ONE_WEEK_MINUTES;
                    newWeekly.endMinute += ONE_WEEK_MINUTES;
                }
                else {
                    newWeekly.startMinute = 0;
                    newWeekly = Object.assign({}, weekly);
                    newWeekly.startMinute = ONE_WEEK_MINUTES + weekly.startMinute + utcOffset;
                    newWeekly.endMinute = (ONE_WEEK_MINUTES - 1);
                    array2.push(newWeekly);
                }
            }
            else if (newWeekly.endMinute > ONE_WEEK_MINUTES) {
                if (newWeekly.startMinute > ONE_WEEK_MINUTES) {
                    newWeekly.startMinute -= ONE_WEEK_MINUTES;
                    newWeekly.endMinute -= ONE_WEEK_MINUTES;
                } /*  else {
                  newWeekly.endMinute = ONE_WEEK_MINUTES - 1;
        
                  newWeekly = {...weekly};
                  newWeekly.startMinute = 0;
                  newWeekly.endMinute = weekly.endMinute + utcOffset - (ONE_WEEK_MINUTES - 1);
                  array2.push(newWeekly);
                } */
            }
        }
        array2.sort((a, b) => a.startMinute - b.startMinute);
        return array2;
    }
    /**
     * @returns periods starting from Monday
     */
    static getDaysHours(hours) {
        const days = new Array(7);
        for (let i = 0; i < days.length; ++i) {
            days[i] = [];
        }
        for (let i = 0; i < hours.length; ++i) {
            const period = hours[i];
            const day = Math.floor((period.startMinute / ONE_DAY_MINUTES) % 7);
            const start = period.startMinute % ONE_DAY_MINUTES;
            const end = start + (period.endMinute - period.startMinute);
            days[day].push(new Period(start, end));
        }
        for (let i = 0; i < 7; ++i) {
            const start = ONE_DAY_MINUTES * i;
            const end = ONE_DAY_MINUTES * (i + 1);
            let m = start;
            for (let j = 0; j < hours.length; ++j) {
                const period = hours[j];
                if (period.startMinute <= m && period.endMinute >= m) {
                    m = period.endMinute + 1;
                }
            }
            const isFull = m >= end;
            if (isFull) {
                const prevDay = (7 + i - 1) % 7;
                if (days[prevDay].length && days[prevDay][days[prevDay].length - 1].end >= ONE_DAY_MINUTES) {
                    days[prevDay][days[prevDay].length - 1].end = ONE_DAY_MINUTES - 1;
                }
                days[i].length = 0;
                days[i].push(new Period(0, ONE_DAY_MINUTES - 1));
            }
            else {
                const nextDay = (i + 1) % 7;
                if (days[i].length && days[nextDay].length) {
                    const todayLast = days[i][days[i].length - 1];
                    const tomorrowFirst = days[nextDay][0];
                    if (todayLast.end > ONE_DAY_MINUTES && todayLast.end - ONE_DAY_MINUTES + 1 === tomorrowFirst.start) {
                        todayLast.end = ONE_DAY_MINUTES - 1;
                        tomorrowFirst.start = 0;
                    }
                }
            }
        }
        return days;
    }
    static is24x7(hours) {
        if (!hours || !hours.weekly.length)
            return false;
        let last = 0;
        for (let i = 0; i < hours.weekly.length; ++i) {
            const period = hours.weekly[i];
            if (period.startMinute > last + 1)
                return false;
            last = period.endMinute;
        }
        return last >= ONE_WEEK_MINUTES - 1;
    }
    static isOpenNow(adaptedWeeklyOpen) {
        const date = new Date();
        const nowWeekday = (7 + date.getDay() - 1) % 7;
        const nowHours = date.getHours();
        const nowMinutes = date.getMinutes();
        let openNow = false;
        const nowPeriodTime = nowMinutes + nowHours * 60 + nowWeekday * ONE_DAY_MINUTES;
        for (let i = 0; i < adaptedWeeklyOpen.length; ++i) {
            const weeklyPeriod = adaptedWeeklyOpen[i];
            if (nowPeriodTime >= weeklyPeriod.startMinute && nowPeriodTime <= weeklyPeriod.endMinute ||
                (nowPeriodTime + ONE_WEEK_MINUTES) >= weeklyPeriod.startMinute && (nowPeriodTime + ONE_WEEK_MINUTES) <= weeklyPeriod.endMinute ||
                (nowPeriodTime - ONE_WEEK_MINUTES) >= weeklyPeriod.startMinute && (nowPeriodTime - ONE_WEEK_MINUTES) <= weeklyPeriod.endMinute) {
                openNow = true;
                break;
            }
        }
        return { openNow, nowWeekday, nowHours, nowPeriodTime };
    }
    static isFull(periods) {
        if (!periods || !periods.length)
            return false;
        let lastTime = 0;
        for (let i = 0; i < periods.length; ++i) {
            const p = periods[i];
            if (lastTime < p.start) {
                return false;
            }
            lastTime = p.end;
        }
        return lastTime === (ONE_DAY_MINUTES - 1) || lastTime === ONE_DAY_MINUTES;
    }
}
OpeningHours.Period = Period;
export default OpeningHours;
