var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import lastItem from '@helpers/array/lastItem';
import { createMemo } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { useCreatePollContext } from './storeContext';
import { useCreatePollLimits } from './useCreatePollLimits';
export const canSubmitPoll = (store, limits) => {
    var _a, _b;
    if (!store.question)
        return false;
    if (store.question.length > limits.maxQuestionLength)
        return false;
    if (store.description.length > limits.maxDescriptionLength)
        return false;
    const trimmedOptions = [...store.pollOptions];
    if (!checkOptionHasValue(lastItem(trimmedOptions)))
        trimmedOptions.pop();
    if (trimmedOptions.length < 2)
        return false;
    if (trimmedOptions.some((option) => !option.text))
        return false;
    if (store.pollOptions.some((option) => { var _a; return ((_a = option.attachment) === null || _a === void 0 ? void 0 : _a.type) === 'pending'; }))
        return false;
    if (((_a = store.descriptionAttachment) === null || _a === void 0 ? void 0 : _a.type) === 'pending')
        return false;
    if (((_b = store.explanationAttachment) === null || _b === void 0 ? void 0 : _b.type) === 'pending')
        return false;
    if (store.pollOptions.length > limits.maxOptions)
        return false;
    if (store.pollOptions.some((option) => option.text.length > limits.maxOptionLength))
        return false;
    if (new Set(store.pollOptions.map((option) => option.text)).size !== store.pollOptions.length)
        return false;
    if (store.hasCorrectAnswer && !store.pollOptions.some((option) => option.checked))
        return false;
    if (store.hasCorrectAnswer && store.explanation.length > limits.maxExplanationLength)
        return false;
    return true;
};
export const useCanSubmit = () => {
    const { store } = useCreatePollContext();
    const { maxOptions, maxQuestionLength, maxDescriptionLength, maxOptionLength, maxExplanationLength } = useCreatePollLimits();
    return createMemo(() => canSubmitPoll(store, {
        maxDescriptionLength: maxDescriptionLength(),
        maxExplanationLength: maxExplanationLength(),
        maxOptionLength: maxOptionLength(),
        maxOptions: maxOptions(),
        maxQuestionLength: maxQuestionLength()
    }));
};
export const validateCountryRestriction = (store, isBroadcast, onError, countriesElement) => {
    if (!isBroadcast || !store.limitByCountry || store.countriesIso2.length)
        return true;
    onError();
    countriesElement === null || countriesElement === void 0 ? void 0 : countriesElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
};
const finalizeAttachment = (attachment) => {
    if (!attachment || attachment.type === 'pending')
        return undefined;
    return attachment;
};
const finalizeBodyAttachment = (attachment) => {
    const finalized = finalizeAttachment(attachment);
    return (finalized === null || finalized === void 0 ? void 0 : finalized.type) === 'link' ? undefined : finalized;
};
export const getFinalPayload = (context) => {
    const { store, isBroadcast } = context;
    const cloned = structuredClone(unwrap(store));
    if (isBroadcast()) {
        cloned.allowAddingOptions = false;
        cloned.showWhoVoted = false;
    }
    else {
        cloned.restrictToSubscribers = false;
        cloned.limitByCountry = false;
        cloned.countriesIso2 = [];
    }
    if (!cloned.limitByCountry)
        cloned.countriesIso2 = [];
    if (cloned.hasCorrectAnswer || !cloned.showWhoVoted) {
        cloned.allowAddingOptions = false;
    }
    if (!cloned.durationLimited) {
        cloned.timeLimit = undefined;
    }
    if (cloned.pollOptions.length && !checkOptionHasValue(lastItem(cloned.pollOptions))) {
        cloned.pollOptions.pop();
    }
    const { descriptionAttachment, explanationAttachment, pollOptions } = cloned, rest = __rest(cloned, ["descriptionAttachment", "explanationAttachment", "pollOptions"]);
    return Object.assign(Object.assign({}, rest), { descriptionAttachment: finalizeBodyAttachment(descriptionAttachment), explanationAttachment: finalizeBodyAttachment(explanationAttachment), pollOptions: pollOptions.map((_a) => {
            var { attachment } = _a, option = __rest(_a, ["attachment"]);
            return (Object.assign(Object.assign({}, option), { attachment: finalizeAttachment(attachment) }));
        }) });
};
export const hasMeaningfulChanges = (store) => {
    return store.question !== '' ||
        store.description !== '' ||
        store.descriptionAttachment ||
        store.pollOptions.some((option) => option.text !== '' || option.attachment) ||
        store.restrictToSubscribers ||
        store.limitByCountry ||
        (store.hasCorrectAnswer && (store.explanation !== '' || store.explanationAttachment));
};
export const useSupportsMedia = () => {
    const { supportedMediaTypes, canEncodeVideo } = useCreatePollContext();
    return (mediaType) => {
        if (!supportedMediaTypes().includes(mediaType))
            return false;
        // GIFs and videos also requires the editor's encoder to be supported by the browser.
        if (mediaType === 'video' || mediaType === 'gif')
            return canEncodeVideo();
        return true;
    };
};
export const checkOptionHasValue = (option) => {
    return !!option.text || !!option.attachment;
};
export const interactableClass = 'form-field-clickable';
export const createFormFieldClickHandler = (inputField) => (e) => {
    const target = e.target;
    if (target instanceof HTMLElement && !target.closest(`.${interactableClass}`)) {
        inputField.input.focus();
    }
};
