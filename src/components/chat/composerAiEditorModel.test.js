import {canSendFromAiEditor, sendAiEditorResult} from './composerAiEditorModel';

describe('composer AI-editor bridge model', () => {
  it('offers direct send only outside ephemeral, paid, and edit modes', () => {
    expect(canSendFromAiEditor({canSend: true})).toBe(true);
    expect(canSendFromAiEditor({canSend: true, wasEphemeral: true})).toBe(false);
    expect(canSendFromAiEditor({canSend: true, starsAmount: 1})).toBe(false);
    expect(canSendFromAiEditor({canSend: true, editMsgId: 1})).toBe(false);
    expect(canSendFromAiEditor({canSend: false})).toBe(false);
  });

  it('preserves silent, schedule, repeat, effect, ephemeral, and payment sending state', async() => {
    const sendMessageWithForward = vi.fn().mockResolvedValue(true);
    const instance = {
      Class: {sendMessageWithForward},
      chat: {
        getMessageSendingParams: () => ({ephemeral: {ttl: 30}, existing: true}),
        type: 'chat'
      },
      getDefaultParamsForSlowModeTooltip: () => ({mid: 7}),
      paidMessageInterceptor: {kind: 'payment'},
      setInputValue: vi.fn()
    };
    const text = {_: 'textWithEntities', text: 'Edited', entities: [{_: 'messageEntityBold', offset: 0, length: 6}]};
    await sendAiEditorResult({
      instance,
      text,
      options: {
        effect: 42,
        scheduleDate: 1000,
        scheduleRepeatPeriod: 60,
        silent: true
      }
    });

    expect(sendMessageWithForward).toHaveBeenCalledWith({
      text,
      slowModeParams: {mid: 7},
      chatType: 'chat',
      paidMessageInterceptor: {kind: 'payment'},
      sendingParams: {
        ephemeral: {ttl: 30},
        existing: true,
        effect: 42,
        scheduleDate: 1000,
        scheduleRepeatPeriod: 60,
        silent: true
      },
      ephemeral: true
    });
    expect(instance.setInputValue).toHaveBeenCalledWith('');
  });

  it('keeps the draft when sending does not complete', async() => {
    const instance = {
      Class: {sendMessageWithForward: vi.fn().mockResolvedValue(false)},
      chat: {getMessageSendingParams: () => ({}), type: 'chat'},
      getDefaultParamsForSlowModeTooltip: vi.fn(),
      paidMessageInterceptor: undefined,
      setInputValue: vi.fn()
    };
    await sendAiEditorResult({instance, text: {text: 'Edited'}});
    expect(instance.setInputValue).not.toHaveBeenCalled();
  });
});
