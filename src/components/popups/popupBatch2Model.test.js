import {
  buildCalendarMonths,
  moveCountrySelection,
  normalizeDatePickerOptions,
  orderDateRange,
  passwordErrorKey,
  updateDateRange,
  validateCreateContact
} from './popupBatch2Model';

describe('popup batch 2 models', () => {
  it('normalizes calendar bounds and builds Monday-first months', () => {
    const now = new Date(2026, 7, 25, 12);
    const normalized = normalizeDatePickerOptions({
      initDate: new Date(2026, 7, 1),
      minDate: new Date(2026, 7, 10),
      maxDate: new Date(2026, 8, 5)
    }, now);
    expect(normalized.initial.getDate()).toBe(10);
    const months = buildCalendarMonths(normalized.minDate, normalized.maxDate);
    expect(months).toHaveLength(2);
    expect(months[0].days.find(Boolean).date.getDay()).toBe(6);
    expect(months[0].days.filter(Boolean).slice(0, 9).every((day) => day.disabled)).toBe(true);
  });

  it('orders click ranges and returns inclusive timestamp bounds', () => {
    const later = new Date(2026, 7, 20);
    const earlier = new Date(2026, 7, 18);
    const range = updateDateRange(updateDateRange({}, later), earlier);
    expect(range).toEqual({start: earlier, end: later});
    expect(orderDateRange(range.start, range.end).count).toBe(3);
  });

  it('validates contact data and promotes a lone last name', () => {
    expect(validateCreateContact({firstName: '', lastName: 'Lovelace', phone: '+44 20'})).toMatchObject({
      firstName: 'Lovelace', lastName: '', valid: true
    });
    expect(validateCreateContact({firstName: 'Ada', lastName: '', phone: '+'}).valid).toBe(false);
  });

  it('maps password errors and clamps country keyboard navigation', () => {
    expect(passwordErrorKey({type: 'PASSWORD_HASH_INVALID'})).toBe('PASSWORD_HASH_INVALID');
    expect(passwordErrorKey({type: 'FLOOD_WAIT_30'})).toBe('PasscodeLock.TooManyAttempts');
    expect(moveCountrySelection(0, 'ArrowUp', 4)).toBe(0);
    expect(moveCountrySelection(1, 'End', 4)).toBe(3);
    expect(moveCountrySelection(3, 'PageDown', 4)).toBe(3);
  });
});
