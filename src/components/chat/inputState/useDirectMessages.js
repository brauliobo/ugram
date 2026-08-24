import { createEffect, onCleanup } from 'solid-js';
export default function useDirectMessages({ instance, store }) {
    createEffect(() => {
        var _a, _b, _c, _d, _e, _f, _g;
        if (!store.isMonoforumAllChats)
            return;
        instance.getPlaceholderParams().then((params) => instance.updateMessageInputPlaceholder(params));
        if (store.isReplying)
            return;
        (_b = (_a = instance.messageInputField) === null || _a === void 0 ? void 0 : _a.input) === null || _b === void 0 ? void 0 : _b.classList.add('hide');
        (_c = instance.attachMenu) === null || _c === void 0 ? void 0 : _c.classList.add('hide');
        (_d = instance.messageInputField) === null || _d === void 0 ? void 0 : _d.setHidden(true);
        (_e = instance.btnToggleEmoticons) === null || _e === void 0 ? void 0 : _e.setAttribute('disabled', '');
        (_f = instance.btnSend) === null || _f === void 0 ? void 0 : _f.setAttribute('disabled', '');
        (_g = instance.btnSend) === null || _g === void 0 ? void 0 : _g.classList.add('disabled');
        instance.autocompleteHelperController.hideOtherHelpers();
        onCleanup(() => {
            var _a, _b, _c, _d, _e, _f, _g;
            (_b = (_a = instance.messageInputField) === null || _a === void 0 ? void 0 : _a.input) === null || _b === void 0 ? void 0 : _b.classList.remove('hide');
            (_c = instance.attachMenu) === null || _c === void 0 ? void 0 : _c.classList.remove('hide');
            (_d = instance.messageInputField) === null || _d === void 0 ? void 0 : _d.setHidden(false);
            (_e = instance.btnToggleEmoticons) === null || _e === void 0 ? void 0 : _e.removeAttribute('disabled');
            (_f = instance.btnSend) === null || _f === void 0 ? void 0 : _f.removeAttribute('disabled');
            (_g = instance.btnSend) === null || _g === void 0 ? void 0 : _g.classList.remove('disabled');
        });
    });
    createEffect(() => {
        var _a, _b, _c, _d;
        instance.getPlaceholderParams().then((params) => instance.updateMessageInputPlaceholder(params));
        if (!store.isSuggestingUneditablePostChange)
            return;
        (_b = (_a = instance.messageInputField) === null || _a === void 0 ? void 0 : _a.input) === null || _b === void 0 ? void 0 : _b.classList.add('hide');
        (_c = instance.messageInputField) === null || _c === void 0 ? void 0 : _c.setHidden(true);
        (_d = instance.btnToggleEmoticons) === null || _d === void 0 ? void 0 : _d.setAttribute('disabled', '');
        instance.autocompleteHelperController.hideOtherHelpers();
        onCleanup(() => {
            var _a, _b, _c, _d;
            (_b = (_a = instance.messageInputField) === null || _a === void 0 ? void 0 : _a.input) === null || _b === void 0 ? void 0 : _b.classList.remove('hide');
            (_c = instance.messageInputField) === null || _c === void 0 ? void 0 : _c.setHidden(false);
            (_d = instance.btnToggleEmoticons) === null || _d === void 0 ? void 0 : _d.removeAttribute('disabled');
        });
    });
    const canPaste = () => !store.isMonoforumAllChats || store.isReplying;
    return { canPaste };
}
