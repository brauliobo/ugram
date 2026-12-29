import {formatSystemDate, formatSystemDateAndTime} from '@helpers/date/systemDateTime';

export const getFullDate = (date, options = {}) => {
  const dateStyle = options.monthAsNumber ? 'short' : 'long';
  if(options.noTime) {
    return formatSystemDate(date, {dateStyle}, {
      locale: options.locale,
      timeFormat: options.timeFormat
    });
  }
  return formatSystemDateAndTime(date, {
    dateStyle,
    timeStyle: 'short',
    withSeconds: !options.noSeconds,
    locale: options.locale,
    timeFormat: options.timeFormat
  });
};
