import {calculateStarsCommissionAndWithdrawalPrice} from '@components/vueTabs/privacyMessagesModel';

export const PUBLISH_MIN_DELAY_MINUTES = 10;
export const SUGGEST_CHANGE_MIN_DELAY_MINUTES = 1;

export function normalizeInitialTimestamp(timestamp, now = Date.now()) {
  return timestamp && timestamp * 1000 > now + SUGGEST_CHANGE_MIN_DELAY_MINUTES * 60 * 1000 ?
    timestamp :
    undefined;
}

export function normalizeStarsInput(value, maxStars) {
  if(!value) return '';
  return String(Math.min(maxStars, Number(String(value).replace(/\D/g, '')) || 0));
}

export class SuggestPostController {
  constructor(options) {
    this.listeners = new Set();
    this.options = options;
    this.limits = options.getLimits();
    this.stars = options.initialStars ? String(options.initialStars) : '';
    this.timestamp = normalizeInitialTimestamp(options.initialTimestamp, options.now?.() ?? Date.now());
    this.unsubscribeLimits = options.subscribeLimits?.((limits) => {
      this.limits = limits;
      this.stars = normalizeStarsInput(this.stars, this.getMaxStars());
      this.emit();
    });
  }

  getMinStars() {
    return this.limits.suggestedPostStarsMin;
  }

  getMaxStars() {
    return this.limits.suggestedPostStarsMax;
  }

  getSnapshot() {
    const stars = Number(this.stars) || 0;
    const minStars = this.getMinStars();
    const isBadPrice = !!stars && stars < minStars;
    return {
      hasErrors: isBadPrice,
      isBadPrice,
      maxStars: this.getMaxStars(),
      minStars,
      formattedTimestamp: this.timestamp ? this.options.formatTimestamp?.(this.timestamp) || String(this.timestamp) : undefined,
      stars: this.stars,
      timestamp: this.timestamp,
      willReceiveDollars: calculateStarsCommissionAndWithdrawalPrice(stars, this.limits, {
        commissionKey: 'suggestedPostStarsCommission'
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
    this.unsubscribeLimits?.();
    this.unsubscribeLimits = undefined;
    this.listeners.clear();
  }
}
