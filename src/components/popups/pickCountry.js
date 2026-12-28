import PickCountryPopupContent from '@components/popups/PickCountryPopup.vue';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {toastNew} from '@components/toast';

export default function showPickCountryPopup(options) {
  const selected = new Set(options.initial || []);
  let limit = options.limit;
  let limitReachedCallback;
  let getSelection = () => [...selected];
  let replaceSelection = (values) => {
    selected.clear();
    for(const value of values) selected.add(String(value));
  };
  const popup = createVuePopup({
    animateApp: options.animateApp,
    bodyComponent: PickCountryPopupContent,
    bodyProps: {
      excludeVirtual: !!options.excludeVirtual,
      getLimit: () => limit,
      initial: [...selected],
      naming: options.naming,
      onLimitReached: () => {
        if(limitReachedCallback) return limitReachedCallback();
        if(options.limitReachedLangKey) {
          toastNew({
            langPackArguments: [limit],
            langPackKey: options.limitReachedLangKey
          });
        }
      },
      onSelectionChange: (values) => replaceSelection(values),
      registerSelection: (get, replace) => {
        getSelection = get;
        replaceSelection = (values) => {
          selected.clear();
          for(const value of values) selected.add(String(value));
          replace(values);
        };
      }
    },
    buttons: withCancelButton([{
      id: 'save',
      isDefault: true,
      langKey: 'Save',
      testId: options.testId ? `${options.testId}-save` : 'pick-country-save',
      callback: () => options.onSelect(getSelection())
    }]),
    className: 'popup-pick-country-native',
    closable: true,
    mode: VueRegionMode.PURE_VAPOR,
    navigation: options.navigation,
    showAvatar: false,
    testId: options.testId || 'pick-country-popup',
    titleLangKey: options.titleLangKey || 'Country'
  });
  popup.selector = {
    add({key}) {
      if(limit && getSelection().length >= limit) return false;
      replaceSelection([...getSelection(), String(key)]);
      return true;
    },
    addInitial(values) {
      replaceSelection([...getSelection(), ...values]);
    },
    getSelected: () => getSelection(),
    remove(key) {
      replaceSelection(getSelection().filter((value) => value !== String(key)));
      return true;
    },
    replaceSelection(values) {
      replaceSelection(values);
    },
    selected,
    setLimit(value, callback) {
      limit = value;
      limitReachedCallback = callback;
    }
  };
  popup.show();
  return popup;
}
