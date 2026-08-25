import ArchiveDialog from '@components/archiveDialog';

let element;
let snapshot;
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener(snapshot));
}

export function mountArchiveDialogE2E() {
  element?.remove();
  snapshot = {
    dialogs: [{peerId: 1, unread_count: 2}],
    ready: true,
    segments: [],
    totalUnreadCount: 4
  };
  const state = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    openArchiveStories(target) {
      window.__archiveDialogE2E.openedStories += 1;
      target?.focus?.();
    }
  };
  window.__archiveDialogE2E = {
    openedStories: 0,
    update() {
      snapshot = {...snapshot, dialogs: [...snapshot.dialogs, {peerId: 2, unread_count: 0}]};
      emit();
    },
    destroy() {
      element?.remove();
      element = undefined;
      listeners.clear();
      delete window.__archiveDialogE2E;
    }
  };
  element = new ArchiveDialog();
  element.feedProps({state});
  document.body.append(element);
  return element;
}
