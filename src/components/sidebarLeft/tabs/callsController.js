import {canRedialCall, getCallPeerId, startCallForPeer} from '@components/sidebarLeft/tabs/callsModel';

export function createCallsController({getCallHistory, pickContact, startCall}) {
  let messages = [];
  let offsetId = 0;
  let isLoading = false;
  let isEnd = false;
  const listeners = new Set();

  const notify = () => {
    const snapshot = {messages: [...messages], isLoading, isEnd};
    listeners.forEach((listener) => listener(snapshot));
  };

  const callPeer = (peerId) => {
    let started = false;
    startCallForPeer(peerId, (userId) => {
      started = true;
      startCall(userId);
    });
    return started;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      listener({messages: [...messages], isLoading, isEnd});
      return () => listeners.delete(listener);
    },
    async loadMore() {
      if(isLoading || isEnd) {
        return;
      }

      isLoading = true;
      notify();
      try {
        const result = await getCallHistory(offsetId);
        messages = messages.concat(result.messages);
        offsetId = result.nextOffsetId || offsetId;
        isEnd = result.isEnd || !result.nextOffsetId;
      } finally {
        isLoading = false;
        notify();
      }
    },
    redial(message) {
      return canRedialCall(message) && callPeer(getCallPeerId(message));
    },
    async createCall() {
      return callPeer(await pickContact());
    }
  };
}
