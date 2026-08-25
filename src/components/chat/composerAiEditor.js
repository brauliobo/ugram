var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
  function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
    function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
    function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
    step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
};
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import trimRichText from '@lib/richTextProcessor/trimRichText';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import {ChatType} from './chatType';
import namedPromises from '@helpers/namedPromises';
import rootScope from '@lib/rootScope';

export default function openComposerAiEditor({instance, inputField, onApply, canSend}) {
  return __awaiter(this, void 0, void 0, function* () {
    const {value, entities} = getRichValueWithCaret(inputField.input, true, false);
    const wasEphemeral = instance.isEphemeralComposerMode();
    const {module: {openAiEditorPopup}, initialTones} = yield namedPromises({
      module: import('@components/popups/aiEditorPopup'),
      initialTones: rootScope.managers.acknowledged.aiTonesManager.getTones().then((ackedTones) =>
        ackedTones.cached ? ackedTones.result : undefined)
    });

    openAiEditorPopup({
      peerId: instance.chat.peerId,
      text: Object.assign({_: 'textWithEntities'}, trimRichText(value, entities)),
      onApply,
      canSendWhenOnline: instance.canSendWhenOnline,
      isScheduled: instance.chat.type === ChatType.Scheduled,
      onSend: !wasEphemeral &&
        !instance.chat.starsAmount &&
        !instance.editMsgId &&
        canSend ? (text, options) => __awaiter(this, void 0, void 0, function* () {
        const sendingParams = Object.assign(Object.assign({}, instance.chat.getMessageSendingParams()), {
          silent: options?.silent,
          scheduleDate: options?.scheduleDate,
          scheduleRepeatPeriod: options?.scheduleRepeatPeriod,
          effect: options?.effect
        });
        const result = yield instance.Class.sendMessageWithForward({
          text,
          slowModeParams: instance.getDefaultParamsForSlowModeTooltip(),
          chatType: instance.chat.type,
          paidMessageInterceptor: instance.paidMessageInterceptor,
          sendingParams,
          ephemeral: !!sendingParams.ephemeral
        });
        if(result) {
          instance.setInputValue('');
        }
      }) : undefined,
      initialTones
    }, SolidJSHotReloadGuardProvider);
  });
}
