import {
  DEFAULT_MAX_STARS,
  SuggestPostController,
  normalizeInitialTimestamp,
  normalizeStarsInput
} from './model';

describe('suggest-post popup model', () => {
  it('normalizes limits and rejects stale initial publishing times', () => {
    expect(normalizeStarsInput('12x34', 1000)).toBe('1000');
    expect(normalizeStarsInput('', DEFAULT_MAX_STARS)).toBe('');
    expect(normalizeInitialTimestamp(1060, 1_000_000)).toBeUndefined();
    expect(normalizeInitialTimestamp(1061, 1_000_000)).toBe(1061);
  });

  it('tracks app-config validation and emits the unchanged public payload', () => {
    let updateConfig;
    const onFinish = vi.fn();
    const controller = new SuggestPostController({
      getAppConfig: () => ({
        stars_suggested_post_amount_min: 5,
        stars_suggested_post_amount_max: 100,
        stars_suggested_post_commission_permille: 700,
        stars_usd_withdraw_rate_x1000: 1300
      }),
      initialStars: 4,
      initialTimestamp: 2000,
      now: () => 1_000_000,
      onFinish,
      showDatePicker: vi.fn(),
      subscribeAppConfig: (listener) => {
        updateConfig = listener;
        return vi.fn();
      }
    });

    expect(controller.getSnapshot()).toMatchObject({
      hasErrors: true,
      stars: '4',
      timestamp: 2000
    });
    expect(controller.finish()).toBe(false);
    controller.setStars('25 stars');
    expect(controller.getSnapshot().willReceiveDollars).toBe(0.23);
    expect(controller.finish()).toBe(true);
    expect(onFinish).toHaveBeenCalledWith({stars: 25, timestamp: 2000});

    updateConfig({
      stars_suggested_post_amount_min: 30,
      stars_suggested_post_amount_max: 20
    });
    expect(controller.getSnapshot()).toMatchObject({
      hasErrors: true,
      maxStars: 20,
      minStars: 30,
      stars: '20'
    });
  });

  it('opens the time picker with a ten-minute floor and stores its result', () => {
    const showDatePicker = vi.fn();
    const controller = new SuggestPostController({
      now: () => new Date(2026, 7, 25, 12, 5, 20).getTime(),
      onFinish: vi.fn(),
      showDatePicker
    });
    controller.openDatePicker();
    const options = showDatePicker.mock.calls[0][0];
    expect(options.withTime).toBe(true);
    expect(options.minTimeDate).toEqual(new Date(2026, 7, 25, 12, 15, 20));
    expect(options.minDate).toEqual(new Date(2026, 7, 25, 0, 0, 0));
    options.onPick(12345);
    expect(controller.getSnapshot().timestamp).toBe(12345);
  });
});
