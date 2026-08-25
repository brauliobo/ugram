export function canSendFromAiEditor({canSend, editMsgId, starsAmount, wasEphemeral}) {
  return !wasEphemeral && !starsAmount && !editMsgId && canSend;
}

export async function sendAiEditorResult({instance, text, options = {}}) {
  const sendingParams = {
    ...instance.chat.getMessageSendingParams(),
    silent: options.silent,
    scheduleDate: options.scheduleDate,
    scheduleRepeatPeriod: options.scheduleRepeatPeriod,
    effect: options.effect
  };
  const result = await instance.Class.sendMessageWithForward({
    text,
    slowModeParams: instance.getDefaultParamsForSlowModeTooltip(),
    chatType: instance.chat.type,
    paidMessageInterceptor: instance.paidMessageInterceptor,
    sendingParams,
    ephemeral: !!sendingParams.ephemeral
  });
  if(result) instance.setInputValue('');
}
