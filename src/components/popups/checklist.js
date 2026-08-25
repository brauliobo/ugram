import {VueRegionMode} from '@/vue';
import {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import ChecklistPopup from './ChecklistPopup.vue';

function textValue(value) {
  return value?.text || value || '';
}

export default function showChecklistPopup(options) {
  const {chat, editMessage, focusItemId, appending} = options;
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
      maxItems: 10,
      itemLengthMax: 255,
      allowOthersToMarkAsDone: !!editMessage?.media?.todo?.pFlags?.others_can_complete,
      allowOthersToAddTasks: !!editMessage?.media?.todo?.pFlags?.others_can_append,
      onSubmit: (payload) => submit({popup, chat, editMessage, appending, payload}),
      onCancel: () => popup.hide()
    },
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'checklist-popup'
  });
  rootScope.managers.apiManager.getAppConfig().then((config) => {
    popup.setLayoutProps({
      maxItems: config.todo_items_max ?? 10,
      itemLengthMax: config.todo_item_length_max ?? 255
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
      await popup.managers.appMessagesManager.appendTodo({
        peerId: chat.peerId,
        mid: editMessage.mid,
        tasks: tasks.map((task, index) => ({
          _: 'todoItem',
          id: maxId + index + 1,
          title: {_:'textWithEntities', text: task.title, entities: []}
        }))
      });
    } else {
      const inputMedia = {
        _: 'inputMediaTodo',
        todo: {
          _: 'todoList',
          pFlags: {
            others_can_append: payload.allowOthersToAddTasks || undefined,
            others_can_complete: payload.allowOthersToMarkAsDone || undefined
          },
          title: {_:'textWithEntities', text: payload.title, entities: []},
          list: payload.tasks.map((task, index) => ({
            _: 'todoItem',
            id: editMessage ? task.id : index + 1,
            title: {_:'textWithEntities', text: task.title, entities: []}
          }))
        }
      };
      if(editMessage) {
        await popup.managers.appMessagesManager.editMessage(editMessage, editMessage.message, {newMedia: inputMedia});
      } else {
        const sendingParams = chat.getMessageSendingParams();
        const confirmedPaymentResult = await chat.input.paidMessageInterceptor.prepareStarsForPayment(1);
        if(confirmedPaymentResult === PAYMENT_REJECTED) return;
        sendingParams.confirmedPaymentResult = confirmedPaymentResult;
        popup.hide();
        popup.managers.appMessagesManager.sendOther({...sendingParams, inputMedia});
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
