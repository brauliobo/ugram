import {createObservableSnapshot} from '@helpers/observableSnapshot';

// * the chat list shows only unread chats - of whichever folder is open, until it is turned off.
// * Turned on and off by `appDialogsManager.setUnreadOnly`, which rebuilds the list
const unreadOnlySnapshot = createObservableSnapshot(false);

const unreadOnly = () => unreadOnlySnapshot.getSnapshot();
unreadOnly.getSnapshot = unreadOnlySnapshot.getSnapshot;
unreadOnly.subscribe = unreadOnlySnapshot.subscribe;

const setUnreadOnly = (value) => {
  unreadOnlySnapshot.setSnapshot(value);
  return unreadOnlySnapshot.getSnapshot();
};

export function getChatListUnreadOnly() {
  return unreadOnlySnapshot.getSnapshot();
}

export default function useChatListUnreadOnly() {
  return [unreadOnly, setUnreadOnly];
}
