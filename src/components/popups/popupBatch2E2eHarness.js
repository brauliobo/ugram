import backend from '@backend';
import I18n from '@lib/langPack';
import showCreateContactPopup from '@components/popups/createContact';
import showDatePickerPopup from '@components/popups/datePicker';
import {passwordPopup} from '@components/popups/password';
import showPickCountryPopup from '@components/popups/pickCountry';

export function mountPopupBatch2E2E() {
  const calls = [];
  let failPassword = true;
  let failContact = true;
  let resolvePassword;
  const originalCountries = I18n.countriesList;
  I18n.countriesList = [
    {default_name: 'Country.Brazil', iso2: 'BR', country_codes: [{country_code: '55'}]},
    {default_name: 'Country.Canada', iso2: 'CA', country_codes: [{country_code: '1'}]},
    {default_name: 'Country.France', iso2: 'FR', country_codes: [{country_code: '33'}]}
  ];
  for(const country of I18n.countriesList) I18n.strings.set(country.default_name, country.iso2 === 'BR' ? 'Brazil' : country.iso2 === 'CA' ? 'Canada' : 'France');
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'popup-batch2-launcher';
  launcher.textContent = 'Open';
  document.body.append(launcher);
  Object.assign(backend.messages, {getSearchResultsCalendar: async() => ({messages: []})});
  Object.assign(backend.users, {
    getSelf: async() => ({phone: '15551234567'}),
    importContact: async(firstName, lastName, phone) => {
      calls.push(`contact:${firstName}:${lastName}:${phone}`);
      if(failContact) throw Object.assign(new Error('NO_USER'), {type: 'NO_USER'});
      return 7;
    }
  });
  Object.assign(backend.privacy, {
    buildPasswordCheck: async(value) => ({_: 'inputCheckPasswordSRP', value}),
    getPasswordState: async() => ({hint: 'favorite color', pFlags: {has_recovery: true}})
  });
  const common = {animateApp: false, navigation: false};
  const state = {
    calls,
    launcher,
    showContact() {
      showCreateContactPopup({...common, testId: 'fixture-contact'});
    },
    showCountries(limit = 2) {
      showPickCountryPopup({
        ...common,
        initial: [],
        limit,
        onSelect: (values) => calls.push(`countries:${values.join(',')}`),
        testId: 'fixture-countries',
        titleLangKey: 'BoostingSelectCountry'
      });
    },
    showDate(rtl = false) {
      showDatePickerPopup({
        ...common,
        initDate: new Date(2026, 7, 12, 10, 30),
        maxDate: new Date(2026, 8, 5),
        minDate: new Date(2026, 7, 10),
        onPick: (timestamp) => calls.push(`date:${timestamp}`),
        rtl,
        testId: 'fixture-date'
      });
    },
    async showPassword() {
      void passwordPopup({
        ...common,
        callback: (password) => {
          calls.push(`password:${password.value}`);
          if(failPassword) throw Object.assign(new Error('bad password'), {type: 'PASSWORD_HASH_INVALID'});
          return new Promise((resolve) => resolvePassword = resolve);
        },
        descriptionLangKey: 'StarGiftFragmentTransferPassword',
        testId: 'fixture-password',
        titleLangKey: 'PleaseEnterCurrentPassword'
      }).catch(() => {});
    },
    allowContact() {
      failContact = false;
    },
    allowPassword() {
      failPassword = false;
    },
    resolvePassword() {
      resolvePassword?.({url: 'ok'});
    },
    destroy() {
      I18n.countriesList = originalCountries;
      document.querySelectorAll('.vue-popup-host').forEach((host) => host.remove());
      launcher.remove();
      delete window.__popupBatch2E2E;
    }
  };
  window.__popupBatch2E2E = state;
  return state;
}
