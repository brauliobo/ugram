import rootScope from '@lib/rootScope';

export const downloads = Object.freeze({
  setQueue(queueId) {
    return rootScope.managers.apiFileManager.setQueueId(queueId);
  }
});

export default downloads;
