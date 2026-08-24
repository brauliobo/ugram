var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createMessageSpoilerOverlay } from '@components/messageSpoilerOverlay';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { useIsCleaned } from '@hooks/useIsCleaned';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { batch, createEffect, createSignal, onCleanup } from 'solid-js';
import { unwrap } from 'solid-js/store';
export const dataPollViewerIdx = (el, payload) => {
    createEffect(() => {
        const [idx, map] = payload();
        if (idx === undefined)
            return;
        el.dataset.pollViewerIdx = idx.toString();
        map.set(idx, el);
        onCleanup(() => {
            map.delete(idx);
        });
    });
};
export const attachSpoilerOverlay = (descriptionElement, props) => {
    const { HotReloadGuard } = useHotReloadGuard();
    const isCleaned = useIsCleaned();
    let cleanup;
    onCleanup(() => {
        cleanup === null || cleanup === void 0 ? void 0 : cleanup();
    });
    (() => __awaiter(void 0, void 0, void 0, function* () {
        yield Promise.all(unwrap(props.loadPromises) || []); // TranslatableMessage delays the moment when content appears in the DOM
        if (isCleaned() || !descriptionElement.querySelector('.spoiler-text'))
            return;
        const spoilerOverlay = createMessageSpoilerOverlay({
            mid: props.message.mid,
            messageElement: descriptionElement,
            animationGroup: props.animationGroup || 'none'
        }, HotReloadGuard);
        descriptionElement.append(spoilerOverlay.element);
        cleanup = () => {
            spoilerOverlay.dispose();
        };
    }))();
};
export const spinnerThickness = 2 / 12;
export const useChatRights = ({ peerId, rights, getRight }) => {
    const { rootScope } = useHotReloadGuard();
    const [ready, setReady] = createSignal(false);
    const [values, setValues] = createSignal({});
    createEffect(() => {
        const keys = rights();
        let cancelled = false;
        setReady(false);
        setValues({});
        const refresh = () => __awaiter(void 0, void 0, void 0, function* () {
            const results = yield Promise.all(keys.map((k) => getRight(k)));
            if (cancelled)
                return;
            const map = {};
            keys.forEach((k, i) => {
                map[k] = results[i];
            });
            batch(() => {
                setValues(map);
                setReady(true);
            });
        });
        const onChatUpdate = (chatId) => {
            if (peerId() !== chatId.toPeerId(true))
                return;
            refresh();
        };
        subscribeOn(rootScope)('chat_update', onChatUpdate);
        onCleanup(() => {
            cancelled = true;
        });
        refresh();
    });
    const hasRight = (key) => {
        var _a;
        if (!ready())
            return false;
        return (_a = values()[key]) !== null && _a !== void 0 ? _a : false;
    };
    return { ready, hasRight };
};
export const hasSelectedCorrectAnswers = (poll) => {
    var _a, _b, _c, _d, _e;
    if (((_a = poll.chosenIndexes) === null || _a === void 0 ? void 0 : _a.length) !== ((_b = poll.correctIndexes) === null || _b === void 0 ? void 0 : _b.length) || !((_c = poll.chosenIndexes) === null || _c === void 0 ? void 0 : _c.length))
        return false;
    const set = new Set(poll.correctIndexes);
    return (_e = (_d = poll.chosenIndexes) === null || _d === void 0 ? void 0 : _d.every((i) => set.has(i))) !== null && _e !== void 0 ? _e : false;
};
