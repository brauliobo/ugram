import {supportsVideoEncoding} from '@components/mediaEditor/support';
import showDatePickerPopup from '@components/popups/datePicker';
import showPickCountryPopup from '@components/popups/pickCountry';
import {toastNew} from '@components/toast';
import {oneDayInSeconds} from '@lib/constants';
import {CreatePollModel} from './model';
import backend from '@backend';

const MIN_END_TIME_MINUTES = 5;

export class CreatePollController {
  constructor(options) {
    this.options = options;
    this.model = new CreatePollModel(options);
    this.managers = options.managers;
    this.canEncodeVideo = false;
    this.disposed = false;
  }

  async initialize() {
    const [appConfig, canEncodeVideo] = await Promise.all([
      backend.session.getAppConfig(),
      supportsVideoEncoding()
    ]);
    if(this.disposed) return;
    this.canEncodeVideo = canEncodeVideo;
    this.model.setLimits({
      closePeriodMax: appConfig.poll_close_period_max ?? 2628000,
      countriesMax: appConfig.poll_countries_max ?? 12,
      maxDescriptionLength: this.options.isPremium ?
        appConfig.caption_length_limit_premium ?? 4096 :
        appConfig.caption_length_limit_default ?? 1024,
      maxOptions: appConfig.poll_answers_max ?? 12
    });
  }

  supportedFor(slot) {
    const body = ['photo', 'video', 'gif'];
    const option = [...body, 'sticker', 'link'];
    return (slot === 'option' ? option : body).filter((type) =>
      this.model.supportsMedia(type, this.canEncodeVideo));
  }

  openCountries() {
    showPickCountryPopup({
      initial: this.model.state.countriesIso2,
      limit: this.model.limits.countriesMax,
      limitReachedLangKey: 'BoostingSelectUpToWarningCountriesPlural',
      naming: 'poll',
      onSelect: (countriesIso2) => this.model.update({countriesIso2}),
      titleLangKey: 'BoostingSelectCountry'
    });
  }

  openCustomDuration() {
    const minTimeDate = new Date();
    minTimeDate.setMinutes(minTimeDate.getMinutes() + MIN_END_TIME_MINUTES);
    const minDate = new Date(minTimeDate);
    minDate.setHours(0, 0, 0, 0);
    const maxDate = new Date(minDate);
    maxDate.setDate(maxDate.getDate() + Math.floor(this.model.limits.closePeriodMax / oneDayInSeconds));
    showDatePickerPopup({
      initDate: new Date(minTimeDate),
      minSendDateLangKey: 'NewPoll.MinEndTime',
      minDate,
      minTimeDate,
      maxDate,
      withTime: true,
      onPick: (timestamp) => this.model.update({timeLimit: {type: 'timestamp', timestamp}}),
      sendTodayLangKey: 'NewPoll.EndToday',
      sendDateLangKey: 'NewPoll.EndDate'
    });
  }

  submit() {
    if(!this.model.canSubmit) return false;
    if(this.model.isBroadcast && this.model.state.limitByCountry && !this.model.state.countriesIso2.length) {
      toastNew({langPackKey: 'NewPoll.ChooseCountry'});
      return false;
    }
    this.options.onSubmit(this.model.payload());
    return true;
  }

  dispose() {
    this.disposed = true;
    this.model.listeners.clear();
  }
}
