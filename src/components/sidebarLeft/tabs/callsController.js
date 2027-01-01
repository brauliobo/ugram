import {canRedialCall, getCallPeerId, startCallForPeer} from '@components/sidebarLeft/tabs/callsModel';

export function createCallsController({getCallHistory, clearHistory, pickContact, startCall}) {
  let messages = [];
  let offsetId = 0;
  let isLoading = false;
  let isEnd = false;
  let hasLoaded = false;
  let error;
  let isCreatingCall = false;
  const listeners = new Set();

  const notify = () => {
    const snapshot = {messages: [...messages], isLoading, isEnd, hasLoaded, error, isCreatingCall};
    listeners.forEach((listener) => listener(snapshot));
  };

  const mergeMessages = (nextMessages) => {
    const keys = new Set(messages.map((message) => `${getCallPeerId(message)}:${message.id}`));
    for(const message of nextMessages) {
      const key = `${getCallPeerId(message)}:${message.id}`;
      if(!keys.has(key)) {
        keys.add(key);
        messages.push(message);
      }
    }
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
      listener({messages: [...messages], isLoading, isEnd, hasLoaded, error, isCreatingCall});
      return () => listeners.delete(listener);
    },
    async loadMore() {
      if(isLoading || isEnd) {
        return;
      }

      isLoading = true;
      error = undefined;
      notify();
      try {
        const result = await getCallHistory(offsetId);
        mergeMessages(result.messages);
        offsetId = result.nextOffsetId || offsetId;
        isEnd = result.isEnd;
        hasLoaded = true;
      } catch(loadError) {
        error = loadError instanceof Error ? loadError : new Error('Could not load recent calls');
      } finally {
        isLoading = false;
        notify();
      }
    },
    async clearHistory(everyone) {
      isLoading = true;
      notify();
      try {
        const deleted = new Set(await clearHistory(everyone));
        messages = messages.filter((message) => !deleted.has(message.id));
        offsetId = 0;
        isEnd = true;
        error = undefined;
      } finally {
        isLoading = false;
        notify();
      }
    },
    redial(message) {
      return canRedialCall(message) && callPeer(getCallPeerId(message));
    },
    async createCall() {
      if(isCreatingCall)
        return false;
      isCreatingCall = true;
      notify();
      try {
        return callPeer(await pickContact());
      } finally {
        isCreatingCall = false;
        notify();
      }
    }
  };
}
