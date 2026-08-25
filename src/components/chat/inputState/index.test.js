import createChatInputState, {DEFAULT_CHAT_INPUT_STATE} from './index';

function createInstance() {
  let destroy;
  const input = document.createElement('div');
  const attachMenu = document.createElement('button');
  const fileInput = document.createElement('input');
  const starsBadge = document.createElement('span');
  const starsBadgeStars = document.createElement('span');
  const inputStarsCountEl = document.createElement('span');
  const composerControls = {
    setAiEditorState: vi.fn(),
    setAttachmentState: vi.fn(),
    setDisabledState: vi.fn()
  };
  const instance = {
    attachMenu,
    autocompleteHelperController: {hideOtherHelpers: vi.fn()},
    composerControls,
    ephemeralComposer: false,
    fileInput,
    getMiddleware: () => ({onDestroy: (callback) => destroy = callback}),
    getPlaceholderParams: vi.fn(() => Promise.resolve({key: 'placeholder'})),
    messageInputField: {
      input,
      setHidden: vi.fn()
    },
    starsBadge,
    starsBadgeStars,
    updateMessageInputPlaceholder: vi.fn()
  };

  return {destroy: () => destroy(), inputStarsCountEl, instance};
}

describe('chat input state controller', () => {
  test('keeps the complete state contract and file input derivation', () => {
    const {instance} = createInstance();
    const controller = createChatInputState(instance);

    expect(controller.store).toEqual(DEFAULT_CHAT_INPUT_STATE);
    expect(instance.fileInput.multiple).toBe(true);

    controller.set({isEditing: true});
    expect(instance.fileInput.multiple).toBe(false);
    expect(instance.composerControls.setAttachmentState).toHaveBeenLastCalledWith({isEditing: true});

    controller.set({isEditing: false, isSuggesting: true});
    expect(instance.fileInput.multiple).toBe(false);

    instance.ephemeralComposer = true;
    controller.set({isSuggesting: false});
    expect(instance.fileInput.multiple).toBe(false);

    controller.set({messageCount: 1, inputMessageContainerInited: true});
    expect(instance.composerControls.setAiEditorState).toHaveBeenLastCalledWith({
      messageCount: 1,
      containerInited: true
    });
  });

  test('preserves direct-message visibility, disabled and paste semantics', async() => {
    const {instance} = createInstance();
    const controller = createChatInputState(instance);

    controller.set({isMonoforumAllChats: true});
    expect(controller.canPaste()).toBe(false);
    expect(instance.messageInputField.input.classList.contains('hide')).toBe(true);
    expect(instance.attachMenu.classList.contains('hide')).toBe(true);
    expect(instance.composerControls.setDisabledState).toHaveBeenLastCalledWith({emoji: true, send: true});

    controller.set({isReplying: true});
    expect(controller.canPaste()).toBe(true);
    expect(instance.messageInputField.input.classList.contains('hide')).toBe(false);
    expect(instance.attachMenu.classList.contains('hide')).toBe(false);

    controller.set({isSuggestingUneditablePostChange: true});
    expect(instance.messageInputField.input.classList.contains('hide')).toBe(true);
    expect(instance.composerControls.setDisabledState).toHaveBeenLastCalledWith({emoji: true, send: false});
    expect(instance.autocompleteHelperController.hideOtherHelpers).toHaveBeenCalled();

    await Promise.resolve();
    expect(instance.updateMessageInputPlaceholder).toHaveBeenCalled();
  });

  test('derives paid-message badges and restores restricted controls on dispose', () => {
    const {destroy, inputStarsCountEl, instance} = createInstance();
    const controller = createChatInputState(instance);

    controller.set({
      starsBadgeInited: true,
      inputStarsCountEl,
      hasSendButton: true,
      messageCount: 2,
      forwarding: 1,
      starsAmount: 5,
      isMonoforumAllChats: true
    });

    expect(instance.starsBadge.classList.contains('btn-send-stars-badge--active')).toBe(true);
    expect(instance.starsBadgeStars.innerText).toBe('15');
    expect(inputStarsCountEl.textContent).toBe('5');

    destroy();
    expect(instance.messageInputField.input.classList.contains('hide')).toBe(false);
    expect(instance.attachMenu.classList.contains('hide')).toBe(false);
    expect(instance.composerControls.setDisabledState).toHaveBeenLastCalledWith({emoji: false, send: false});
  });
});
