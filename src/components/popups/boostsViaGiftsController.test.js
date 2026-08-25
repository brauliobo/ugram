import {describe, expect, it} from 'vitest';
import {groupedDurationOptions} from './boostsViaGiftsModel';

describe('giveaway controller contracts', () => {
  it('keeps one price option per duration and selects the first adequate quantity', () => {
    const options = [
      {months: 3, users: 1, amount: 10},
      {months: 3, users: 10, amount: 90},
      {months: 12, users: 1, amount: 30},
      {months: 12, users: 25, amount: 600}
    ];
    expect(groupedDurationOptions(options, 8)).toEqual([
      {months: 12, users: 25, amount: 600},
      {months: 3, users: 10, amount: 90}
    ]);
  });
});
