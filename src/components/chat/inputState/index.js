import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';

export const DEFAULT_CHAT_INPUT_STATE = {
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

const DIRECT_MESSAGE_KEYS = new Set([
  'isMonoforumAllChats',
  'isReplying',
  'isSuggestingUneditablePostChange'
]);
const FILE_INPUT_KEYS = new Set(['isEditing', 'isSuggesting']);

function hasChanged(changed, keys) {
  return [...keys].some((key) => changed.has(key));
}

function toggleHiddenInput(instance, hidden) {
  instance.messageInputField?.input?.classList.toggle('hide', hidden);
  instance.messageInputField?.setHidden(hidden);
}

function updateDirectMessages(instance, store) {
  const monoforumRestricted = store.isMonoforumAllChats && !store.isReplying;
  const inputRestricted = monoforumRestricted || store.isSuggestingUneditablePostChange;

  toggleHiddenInput(instance, inputRestricted);
  instance.attachMenu?.classList.toggle('hide', monoforumRestricted);
  instance.composerControls?.setDisabledState({
    emoji: inputRestricted,
    send: monoforumRestricted
  });

  if(inputRestricted) {
    instance.autocompleteHelperController?.hideOtherHelpers();
  }
}

function updateAiEditor(instance, store) {
  instance.composerControls?.setAiEditorState?.({
    messageCount: store.messageCount,
    containerInited: store.inputMessageContainerInited
  });
}

function updateStars(instance, store) {
  if(!store.starsBadgeInited) {
    return;
  }

  const canSend = store.hasSendButton && !!store.starsAmount;
  const hasSomethingToSend = !!store.messageCount || !!store.forwarding || store.isRecording;
  const totalStarsAmount = store.starsAmount * Math.max(1, store.forwarding + store.messageCount);
  const forwardedMessagesStarsAmount = store.starsAmount;

  instance.starsBadge.classList.toggle('btn-send-stars-badge--active', canSend && hasSomethingToSend);
  instance.starsBadgeStars.innerText = !isNaN(totalStarsAmount) ?
    numberThousandSplitterForStars(totalStarsAmount) :
    '';

  if(store.inputStarsCountEl && forwardedMessagesStarsAmount) {
    store.inputStarsCountEl.textContent = numberThousandSplitterForStars(forwardedMessagesStarsAmount);
  }
}

export default function createChatInputState(instance, initial = DEFAULT_CHAT_INPUT_STATE) {
  const store = {...initial};
  const listeners = new Set();
  let disposed = false;

  function reconcile(changed, force = false) {
    if(force || hasChanged(changed, FILE_INPUT_KEYS)) {
      if(instance.fileInput) {
        instance.fileInput.multiple = !store.isEditing && !store.isSuggesting && !instance.ephemeralComposer;
      }
      instance.composerControls?.setAttachmentState({isEditing: store.isEditing});
    }

    if(force || hasChanged(changed, DIRECT_MESSAGE_KEYS)) {
      instance.getPlaceholderParams().then((params) => instance.updateMessageInputPlaceholder(params));
      updateDirectMessages(instance, store);
    }

    updateStars(instance, store);
    updateAiEditor(instance, store);
  }

  function set(patch) {
    if(disposed) {
      return;
    }

    const changed = new Set();
    Object.entries(patch).forEach(([key, value]) => {
      if(store[key] !== value) {
        store[key] = value;
        changed.add(key);
      }
    });
    if(!changed.size) {
      return;
    }

    reconcile(changed);
    listeners.forEach((listener) => listener(store, changed));
  }

  function refresh() {
    if(!disposed) {
      reconcile(new Set(), true);
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function dispose() {
    if(disposed) {
      return;
    }
    disposed = true;
    toggleHiddenInput(instance, false);
    instance.attachMenu?.classList.remove('hide');
    instance.composerControls?.setDisabledState({emoji: false, send: false});
    listeners.clear();
  }

  instance.getMiddleware()?.onDestroy(() => dispose());
  reconcile(new Set(), true);

  return {
    store,
    set,
    canPaste: () => !store.isMonoforumAllChats || store.isReplying,
    refresh,
    subscribe,
    dispose
  };
}
