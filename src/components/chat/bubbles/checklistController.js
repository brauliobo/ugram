import backend from '@backend';

function createSnapshot(message, out) {
  const checklist = message.media;
  const completionsById = Object.fromEntries((checklist.completions || []).map(completion => [completion.id, completion]));
  const isGroupChecklist = backend.model.media.isTodoOthersCanComplete(checklist.todo);
  return {
    checklist,
    completionsById,
    isFullyCompleted: checklist.todo.list.every(item => !!completionsById[item.id]),
    isGroupChecklist,
    isReadonly: backend.model.message.isForwarded(message) || (!out && !isGroupChecklist),
    message
  };
}

export function createChecklistController(options) {
  let disposed = false;
  let snapshot = createSnapshot(options.messageController.get(), options.out);
  const listeners = new Set();
  const unsubscribe = options.messageController.subscribe(message => {
    if(disposed) return;
    snapshot = createSnapshot(message, options.out);
    listeners.forEach(listener => listener(snapshot));
  });

  async function toggleTask(taskId) {
    const {actions} = options;
    const {message} = snapshot;
    if(backend.model.message.isForwarded(message)) {
      actions.toast({langPackKey: 'ChecklistReadonlyForwarded'});
      return;
    }
    if(snapshot.isReadonly) {
      actions.toast({
        langPackArguments: [await actions.wrapPeerTitle({peerId: backend.model.message.senderPeerId(message)})],
        langPackKey: 'ChecklistReadonlyPersonal'
      });
      return;
    }
    if(!actions.isPremium()) {
      actions.showPremium();
      return;
    }
    actions.updateTodo({
      action: snapshot.completionsById[taskId] ? 'uncomplete' : 'complete',
      mid: backend.model.message.id(message),
      peerId: options.peerId,
      taskId
    });
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    unsubscribe();
    listeners.clear();
  }

  return {
    dispose,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggleTask
  };
}
