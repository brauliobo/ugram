import {calculateStarsCommissionAndWithdrawalPrice} from '@components/vueTabs/privacyMessagesModel';

export const DEFAULT_MIN_STARS = 5;
export const DEFAULT_MAX_STARS = 100000;
export const PUBLISH_MIN_DELAY_MINUTES = 10;
export const SUGGEST_CHANGE_MIN_DELAY_MINUTES = 1;

export function normalizeInitialTimestamp(timestamp, now = Date.now()) {
  return timestamp && timestamp * 1000 > now + SUGGEST_CHANGE_MIN_DELAY_MINUTES * 60 * 1000 ?
    timestamp :
    undefined;
}

export function normalizeStarsInput(value, maxStars = DEFAULT_MAX_STARS) {
  if(!value) return '';
  return String(Math.min(maxStars, Number(String(value).replace(/\D/g, '')) || 0));
}

export class SuggestPostController {
  constructor(options) {
    this.listeners = new Set();
    this.options = options;
    this.appConfig = options.getAppConfig?.() || {};
    this.stars = options.initialStars ? String(options.initialStars) : '';
    this.timestamp = normalizeInitialTimestamp(options.initialTimestamp, options.now?.() ?? Date.now());
    this.unsubscribeAppConfig = options.subscribeAppConfig?.((appConfig) => {
      this.appConfig = appConfig || {};
      this.stars = normalizeStarsInput(this.stars, this.getMaxStars());
      this.emit();
    });
  }

  getMinStars() {
    return this.appConfig.stars_suggested_post_amount_min || DEFAULT_MIN_STARS;
  }

  getMaxStars() {
    return this.appConfig.stars_suggested_post_amount_max || DEFAULT_MAX_STARS;
  }

  getSnapshot() {
    const stars = Number(this.stars) || 0;
    const isBadPrice = !!stars && stars < this.getMinStars();
    return {
      hasErrors: isBadPrice,
      isBadPrice,
      maxStars: this.getMaxStars(),
      minStars: this.getMinStars(),
      formattedTimestamp: this.timestamp ? this.options.formatTimestamp?.(this.timestamp) || String(this.timestamp) : undefined,
      stars: this.stars,
      timestamp: this.timestamp,
      willReceiveDollars: calculateStarsCommissionAndWithdrawalPrice(stars, this.appConfig, {
        commissionKey: 'stars_suggested_post_commission_permille'
      }).willReceiveDollars
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  emit() {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  setStars(value) {
    this.stars = normalizeStarsInput(value, this.getMaxStars());
    this.emit();
  }

  setTimestamp(timestamp) {
    this.timestamp = timestamp;
    this.emit();
  }

  openDatePicker() {
    const minTimeDate = new Date(this.options.now?.() ?? Date.now());
    minTimeDate.setMinutes(minTimeDate.getMinutes() + PUBLISH_MIN_DELAY_MINUTES);
    const minDate = new Date(minTimeDate);
    minDate.setHours(0, 0, 0, 0);
    this.options.showDatePicker({
      initDate: new Date(minTimeDate),
      minDate,
      minTimeDate,
      withTime: true,
      onPick: (timestamp) => this.setTimestamp(timestamp)
    });
  }

  finish() {
    const snapshot = this.getSnapshot();
    if(snapshot.hasErrors) return false;
    this.options.onFinish({
      stars: Number(snapshot.stars) || undefined,
      timestamp: snapshot.timestamp || undefined
    });
    return true;
  }

  destroy() {
    this.unsubscribeAppConfig?.();
    this.unsubscribeAppConfig = undefined;
    this.listeners.clear();
  }
}
