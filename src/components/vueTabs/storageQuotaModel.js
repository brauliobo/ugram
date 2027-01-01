import formatBytesPure from '@helpers/formatBytesPure';
import {DurationType} from '@helpers/formatDuration';
import {
  oneDayInSeconds,
  oneMonthInSeconds,
  oneWeekInSeconds,
  oneYearInSeconds
} from '@lib/constants';
import {defaultLimit} from '@lib/files/mediaStore';

export const decimalsForFormatBytes = 1;

const mb = 1024 * 1024;
const gb = mb * 1024;

export const cacheTimeOptions = [
  {value: oneDayInSeconds, duration: 1, type: DurationType.Days},
  {value: oneDayInSeconds * 2, duration: 2, type: DurationType.Days},
  {value: oneDayInSeconds * 3, duration: 3, type: DurationType.Days},
  {value: oneDayInSeconds * 4, duration: 4, type: DurationType.Days},
  {value: oneDayInSeconds * 5, duration: 5, type: DurationType.Days},
  {value: oneDayInSeconds * 6, duration: 6, type: DurationType.Days},
  {value: oneWeekInSeconds, duration: 1, type: DurationType.Weeks},
  {value: oneWeekInSeconds * 2, duration: 2, type: DurationType.Weeks},
  {value: oneWeekInSeconds * 3, duration: 3, type: DurationType.Weeks},
  {value: oneMonthInSeconds, duration: 1, type: DurationType.Months},
  {value: oneMonthInSeconds * 2, duration: 2, type: DurationType.Months},
  {value: oneMonthInSeconds * 3, duration: 3, type: DurationType.Months},
  {value: oneMonthInSeconds * 4, duration: 4, type: DurationType.Months},
  {value: oneMonthInSeconds * 5, duration: 5, type: DurationType.Months},
  {value: oneMonthInSeconds * 6, duration: 6, type: DurationType.Months},
  {value: oneYearInSeconds, duration: 1, type: DurationType.Years},
  {value: 0}
];

export function getCacheSizeOptions() {
  return [
    100 * mb, 200 * mb, 300 * mb, 400 * mb, 500 * mb,
    600 * mb, 700 * mb, 800 * mb, 900 * mb,
    1 * gb, 2 * gb, 3 * gb, 4 * gb, 5 * gb,
    6 * gb, 7 * gb, 8 * gb, 9 * gb, 10 * gb,
    -1
  ];
}

export function getInitialCacheTimeIdx(cacheTTL) {
  if(cacheTTL === 0) return cacheTimeOptions.length - 1;
  const value = cacheTTL ?? oneWeekInSeconds;
  let foundIdx = 0;
  for(let index = 1; index < cacheTimeOptions.length - 1; index++) {
    if(cacheTimeOptions[index].value <= value)
      foundIdx = index;
  }
  return foundIdx;
}

export function getInitialCacheSizeIdx(cacheSize, options = getCacheSizeOptions()) {
  const value = cacheSize || defaultLimit;
  if(value === -1)
    return options.length - 1;

  let foundIdx = 0;
  for(let index = 1; index < options.length - 1; index++) {
    if(options[index] <= value)
      foundIdx = index;
  }
  return foundIdx;
}

export function formatCacheSize(size) {
  return formatBytesPure(size, decimalsForFormatBytes);
}
