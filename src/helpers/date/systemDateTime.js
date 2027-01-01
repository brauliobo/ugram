import {getPlatformSystemFormatting} from '@/ugram/platform';

const DATE_OPTION_KEYS = ['dateStyle', 'year', 'month', 'day', 'weekday', 'era'];

let activeTimeFormat = 'system';
const formatterCache = new Map();
let batchFormatting;

function readPlatformFormatting() {
  try {
    if(batchFormatting === undefined) {
      batchFormatting = getPlatformSystemFormatting();
      queueMicrotask(() => batchFormatting = undefined);
    }
    return batchFormatting;
  } catch{
    return null;
  }
}

export function getSystemLocale() {
  const platformLocale = readPlatformFormatting()?.locale;
  if(platformLocale) {
    return platformLocale;
  }
  try {
    return new Intl.DateTimeFormat().resolvedOptions().locale || undefined;
  } catch{
    return undefined;
  }
}

export function getSystemHourCycle(locale) {
  if(!locale) {
    const platformHourCycle = readPlatformFormatting()?.hourCycle;
    if(platformHourCycle === 'h12' || platformHourCycle === 'h23') {
      return platformHourCycle;
    }
  }
  try {
    const resolved = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit'
    }).resolvedOptions();
    if(resolved.hourCycle === 'h11' || resolved.hourCycle === 'h12' || resolved.hour12 === true) {
      return 'h12';
    }
  } catch{
    // Fall back to 24-hour clock when Intl resolution fails.
  }
  return 'h23';
}

export function getSystemTimeFormat(locale) {
  return getSystemHourCycle(locale);
}

export function normalizeTimeFormat(format) {
  if(format === undefined || format === null || format === '' || format === 'system') {
    return 'system';
  }
  const normalized = String(format).trim().toLowerCase();
  if(normalized === '12h' || normalized === 'h12' || normalized === 'h11') {
    return 'h12';
  }
  if(normalized === '24h' || normalized === 'h23' || normalized === 'h24') {
    return 'h23';
  }
  return 'system';
}

export function clearDateTimeFormatCache() {
  batchFormatting = undefined;
  formatterCache.clear();
}

export function getActiveTimeFormat() {
  return activeTimeFormat;
}

export function setActiveTimeFormat(format) {
  const normalized = normalizeTimeFormat(format);
  if(normalized !== activeTimeFormat) {
    activeTimeFormat = normalized;
    clearDateTimeFormatCache();
  }
  return activeTimeFormat;
}

export function getSystemDateTimeFormat(options = {}, config = {}) {
  const platformFormatting = config.locale === undefined ? readPlatformFormatting() : null;
  const locale = config.locale ?? platformFormatting?.locale ?? getSystemLocale();
  const tf = normalizeTimeFormat(config.timeFormat ?? activeTimeFormat);
  const effectiveHourCycle = (tf === 'h12' || tf === 'h23')
    ? tf
    : (config.locale === undefined && (platformFormatting?.hourCycle === 'h12' || platformFormatting?.hourCycle === 'h23')
      ? platformFormatting.hourCycle
      : '');
  const key = `${locale || ''}|${effectiveHourCycle || tf}|${JSON.stringify(options)}`;
  let formatter = formatterCache.get(key);
  if(!formatter) {
    const hasTimeComponent = options.hour !== undefined || options.timeStyle !== undefined;
    const resolvedOptions = {...options};
    if(
      hasTimeComponent &&
      resolvedOptions.hour12 === undefined &&
      resolvedOptions.hourCycle === undefined &&
      (effectiveHourCycle === 'h12' || effectiveHourCycle === 'h23')
    ) {
      resolvedOptions.hourCycle = effectiveHourCycle;
    }
    try {
      formatter = new Intl.DateTimeFormat(locale, resolvedOptions);
    } catch{
      formatter = new Intl.DateTimeFormat(undefined, resolvedOptions);
    }
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export function toDate(value, fromSeconds = false) {
  if(value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if(typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(fromSeconds ? value * 1000 : value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export function formatSystemDateTime(value, options = {}, config = {}) {
  const date = toDate(value);
  if(!date) return '';
  try {
    return getSystemDateTimeFormat(options, config).format(date);
  } catch{
    return '';
  }
}

export function formatSystemTime(value, {withSeconds = false, timeFormat, locale} = {}) {
  return formatSystemDateTime(
    value,
    {
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? {second: '2-digit'} : {})
    },
    {timeFormat, locale}
  );
}

export function formatSystemDate(value, options = {}, config = {}) {
  const hasDateKey = DATE_OPTION_KEYS.some((key) => options[key] !== undefined);
  const resolvedOptions = hasDateKey ? options : {...options, dateStyle: 'short'};
  return formatSystemDateTime(value, resolvedOptions, config);
}

export function formatSystemDateAndTime(
  value,
  {dateStyle = 'medium', timeStyle = 'short', withSeconds = false, timeFormat, locale} = {}
) {
  return formatSystemDateTime(
    value,
    {
      dateStyle,
      timeStyle: withSeconds ? 'medium' : timeStyle
    },
    {timeFormat, locale}
  );
}

export function formatSystemTimestamp(unixSeconds, options) {
  return formatSystemDateAndTime(toDate(unixSeconds, true), options);
}

export function formatSystemDateTimestamp(unixSeconds, options, config) {
  return formatSystemDate(toDate(unixSeconds, true), options, config);
}

export function formatSystemTimeTimestamp(unixSeconds, options) {
  return formatSystemTime(toDate(unixSeconds, true), options);
}

export function formatFilenameTimestamp(value) {
  const date = toDate(value);
  if(!date) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}
