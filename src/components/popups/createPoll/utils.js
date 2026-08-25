import {getFinalPayload as serializePoll} from './model';

export {canSubmitPoll, checkOptionHasValue, hasMeaningfulChanges} from './model';

export const getFinalPayload = (value, isBroadcast) => value?.store ?
  serializePoll(value.store, value.isBroadcast()) : serializePoll(value, isBroadcast);
export const validateCountryRestriction = (store, isBroadcast, onError, countriesElement) => {
    if (!isBroadcast || !store.limitByCountry || store.countriesIso2.length)
        return true;
    onError();
    countriesElement === null || countriesElement === void 0 ? void 0 : countriesElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
};
