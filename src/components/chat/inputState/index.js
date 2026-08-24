import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import { createRoot } from 'solid-js';
import { createStore } from 'solid-js/store';
import { useAiEditorButton } from './useAiEditorButton';
import useDirectMessages from './useDirectMessages';
import useFileInput from './useFileInput';
import useStarsState from './useStarsState';
const DEFAULT_STORE = {
    starsBadgeInited: false,
    inputStarsCountEl: null,
    hasSendButton: false,
    isRecording: false,
    messageCount: 0,
    forwarding: 0,
    starsAmount: 0,
    isEditing: false,
    isSuggesting: false,
    isMonoforumAllChats: false,
    isReplying: false,
    isSuggestingUneditablePostChange: false,
    inputMessageContainerInited: false
};
export default function createChatInputState(instance, initial = DEFAULT_STORE) {
    return createRoot((dispose) => {
        var _a;
        (_a = instance.getMiddleware()) === null || _a === void 0 ? void 0 : _a.onDestroy(() => void dispose());
        const [store, set] = createStore(Object.assign({}, initial));
        const context = { instance, store, setStore: set };
        useStarsState(context);
        useFileInput(context);
        const { canPaste } = useDirectMessages(context);
        useAiEditorButton({
            forceHidden: () => store.messageCount !== 1,
            instance,
            container: () => {
                if (store.inputMessageContainerInited)
                    return instance.inputMessageContainer;
            },
            inputField: () => instance.messageInputField,
            onApply: (text) => {
                const node = wrapDraftText(text.text, {
                    entities: text.entities,
                    middleware: instance.getMiddleware(),
                    wrappingForPeerId: instance.chat.peerId
                });
                instance.setInputValue(node, false, true);
            },
            appendTo: () => instance.newMessageWrapper,
            canSend: true
        });
        return { store, set, canPaste, dispose };
    });
}
