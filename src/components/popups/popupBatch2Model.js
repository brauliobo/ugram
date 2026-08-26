const DAY_MS = 24 * 60 * 60 * 1000;

export function dateKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function monthKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

export function normalizeDatePickerOptions(options, now = new Date()) {
  const minDate = new Date(options.minDate || '2013-08-01T00:00:00');
  minDate.setHours(0, 0, 0, 0);
  const defaultMax = new Date(now);
  if(options.withTime) {
    defaultMax.setFullYear(defaultMax.getFullYear() + 1);
    defaultMax.setDate(defaultMax.getDate() - 1);
  }
  const maxDate = new Date(options.maxDate || defaultMax);
  maxDate.setHours(0, 0, 0, 0);
  const initial = new Date(options.initDate);
  if(initial > maxDate && options.withTime) initial.setTime(now.getTime());
  if(options.addMinutes) initial.setMinutes(initial.getMinutes() + 10);
  if(initial < minDate) {
    initial.setFullYear(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
  }
  return {initial, maxDate, minDate};
}

export function buildCalendarMonths(minDate, maxDate, firstDayOfWeek = 1) {
  const months = [];
  const cursor = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const finalMonth = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
  while(cursor <= finalMonth) {
    const days = [];
    const leading = (cursor.getDay() - firstDayOfWeek + 7) % 7;
    for(let index = 0; index < leading; index++) days.push(undefined);
    const day = new Date(cursor);
    while(day.getMonth() === cursor.getMonth()) {
      const date = new Date(day);
      days.push({date, disabled: date < minDate || date > maxDate, key: dateKey(date)});
      day.setDate(day.getDate() + 1);
    }
    while(days.length % 7) days.push(undefined);
    months.push({date: new Date(cursor), days, key: monthKey(cursor)});
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

export function orderDateRange(first, second = first) {
  const start = new Date(first < second ? first : second);
  const end = new Date(first < second ? second : first);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return {
    count: Math.round((end.getTime() - start.getTime()) / DAY_MS),
    from: Math.floor(start.getTime() / 1000),
    to: Math.floor(end.getTime() / 1000)
  };
}

export function updateDateRange(range, date) {
  if(!range.start || range.end) return {start: date, end: undefined};
  return date < range.start ? {start: date, end: range.start} : {start: range.start, end: date};
}

export function validateCreateContact({firstName, lastName, phone}) {
  const normalized = {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    phone: phone.trim()
  };
  if(!normalized.firstName && normalized.lastName) {
    normalized.firstName = normalized.lastName;
    normalized.lastName = '';
  }
  return {
    ...normalized,
    nameValid: !!normalized.firstName,
    phoneValid: /\d/.test(normalized.phone),
    valid: !!normalized.firstName && /\d/.test(normalized.phone)
  };
}

export function passwordErrorKey(error) {
  const type = error?.type || '';
  if(type === 'PASSWORD_HASH_INVALID' || type === 'SRP_PASSWORD_CHANGED') return 'PASSWORD_HASH_INVALID';
  if(type.startsWith('FLOOD_WAIT_')) return 'PasscodeLock.TooManyAttempts';
  if(type === 'CHAT_CREATOR_REQUIRED' || type === 'CHANNEL_INVALID' || type === 'PARTICIPANT_MISSING') return 'ChatOwnershipNotAvailable';
  if(type === 'CHANNELS_ADMIN_PUBLIC_TOO_MUCH' || type === 'CHANNELS_ADMIN_LOCATED_TOO_MUCH' || type === 'ADMINS_TOO_MUCH') return 'ChatOwnershipTransferError';
  return 'Error.AnError';
}

export function moveCountrySelection(current, key, length, pageSize = 8) {
  if(!length) return -1;
  if(key === 'Home') return 0;
  if(key === 'End') return length - 1;
  const delta = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 :
    key === 'PageDown' ? pageSize : key === 'PageUp' ? -pageSize : 0;
  if(!delta) return current;
  return Math.max(0, Math.min(length - 1, (current < 0 ? 0 : current) + delta));
}
