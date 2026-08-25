import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import namedPromises from '@helpers/namedPromises';
import rootScope from '@lib/rootScope';
import trimRichText from '@lib/richTextProcessor/trimRichText';
import {ChatType} from './chatType';
import {canSendFromAiEditor, sendAiEditorResult} from './composerAiEditorModel';

export default async function openComposerAiEditor({instance, inputField, onApply, canSend}) {
  const {value, entities} = getRichValueWithCaret(inputField.input, true, false);
  const wasEphemeral = instance.isEphemeralComposerMode();
  const {module: {openAiEditorPopup}, initialTones} = await namedPromises({
    module: import('@components/popups/aiEditorPopup'),
    initialTones: rootScope.managers.acknowledged.aiTonesManager.getTones().then((ackedTones) =>
      ackedTones.cached ? ackedTones.result : undefined)
  });
  const exposeSend = canSendFromAiEditor({
    canSend,
    editMsgId: instance.editMsgId,
    starsAmount: instance.chat.starsAmount,
    wasEphemeral
  });

  openAiEditorPopup({
    peerId: instance.chat.peerId,
    text: {_: 'textWithEntities', ...trimRichText(value, entities)},
    onApply,
    canSendWhenOnline: instance.canSendWhenOnline,
    isScheduled: instance.chat.type === ChatType.Scheduled,
    onSend: exposeSend ? (text, options) => sendAiEditorResult({instance, text, options}) : undefined,
    initialTones
  });
}
