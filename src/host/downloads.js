import rootScope from '@lib/rootScope';
import {requireHostProxy} from '@/host/runtime';

export const downloads = Object.freeze({
  setQueue(queueId) {
    requireHostProxy('downloads.setQueue');
    return rootScope.managers.apiFileManager.setQueueId(queueId);
  }
});

export default downloads;
