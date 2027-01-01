import {VueRegionMode} from '@/vue';
import {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import {toastNew} from '@components/toast';
import {createVuePopup} from './vuePopupLifecycle';
import ChecklistPopup from './ChecklistPopup.vue';
import backend from '@backend';
import {InputMediaKind} from '@backend/model';

function textValue(value) {
  return value?.text || value || '';
}

export default function showChecklistPopup(options) {
  const {chat, editMessage, focusItemId, appending} = options;
  const initialLimits = backend.session.peekLimits();
  const popup = createVuePopup({
    className: 'popup-checklist',
    closable: true,
    layoutComponent: ChecklistPopup,
    layoutProps: {
      titleKey: appending ? 'ChecklistAddTasks' : editMessage ? 'EditChecklist' : 'NewChecklist',
      confirmKey: editMessage ? 'Save' : 'Create',
      appending,
      title: textValue(editMessage?.media?.todo?.title),
      tasks: editMessage?.media?.todo?.list?.map((item) => ({id: item.id, title: textValue(item.title), existing: true})) || [],
      focusItemId,
      maxItems: initialLimits.checklistItems,
      itemLengthMax: initialLimits.checklistItemLength,
      allowOthersToMarkAsDone: backend.model.media.isTodoOthersCanComplete(editMessage?.media?.todo),
      allowOthersToAddTasks: backend.model.media.isTodoOthersCanAppend(editMessage?.media?.todo),
      onSubmit: (payload) => submit({popup, chat, editMessage, appending, payload}),
      onCancel: () => popup.hide()
    },
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'checklist-popup'
  });
  backend.session.getLimits().then((limits) => {
    popup.setLayoutProps({
      maxItems: limits.checklistItems,
      itemLengthMax: limits.checklistItemLength
    });
  });
  popup.show();
  return popup;
}

async function submit({popup, chat, editMessage, appending, payload}) {
  if(!editMessage && chat.input.isEphemeralComposerMode()) {
    toastNew({langPackKey: 'Ephemeral.UnsupportedContent'});
    return;
  }
  const tasks = payload.tasks.filter((task) => !appending || !task.existing);
  if(!payload.title.trim() && !appending || !tasks.length) return;
  try {
    if(appending) {
      const maxId = editMessage.media.todo.list.reduce((max, item) => Math.max(max, item.id), 0);
      await backend.messages.appendChecklist({
        peerId: chat.peerId,
        mid: backend.model.message.id(editMessage),
        tasks: tasks.map((task, index) => backend.model.input.todoItem({
          id: maxId + index + 1,
          text: task.title
        }))
      });
    } else {
      const inputMedia = backend.model.input.media({
        kind: InputMediaKind.TODO,
        othersCanAppend: payload.allowOthersToAddTasks,
        othersCanComplete: payload.allowOthersToMarkAsDone,
        title: payload.title,
        tasks: payload.tasks.map((task, index) => ({
          id: editMessage ? task.id : index + 1,
          text: task.title
        }))
      });
      if(editMessage) {
        await backend.messages.edit({
          peerId: editMessage.peerId,
          messageId: backend.model.message.id(editMessage),
          scheduled: backend.model.message.isScheduled(editMessage),
          text: backend.model.message.text(editMessage),
          media: inputMedia
        });
      } else {
        const sendingParams = chat.getMessageSendingParams();
        const confirmedPaymentResult = await chat.input.paidMessageInterceptor.prepareStarsForPayment(1);
        if(confirmedPaymentResult === PAYMENT_REJECTED) return;
        sendingParams.confirmedPaymentResult = confirmedPaymentResult;
        popup.hide();
        backend.messages.sendChecklist({...sendingParams, inputMedia});
        if(chat.input.helperType === 'reply') chat.input.clearHelper();
        chat.input.onMessageSent(false, false);
        return;
      }
    }
    popup.hide();
  } catch(error) {
    popup.setError(error);
  }
}
