import {requireHostProxy} from '@/host/runtime';

export const objectUrls = Object.freeze({
  create(payload) {
    return requireHostProxy('objectUrls.create').invoke('createSharedObjectURL', payload);
  },
  onUpdated(listener) {
    return requireHostProxy('objectUrls.onUpdated').addSharedObjectURLUpdateListener(listener);
  },
  release(payload) {
    requireHostProxy('objectUrls.release').invokeVoid('releaseSharedObjectURL', payload);
  },
  set(payload) {
    requireHostProxy('objectUrls.set').invokeVoid('setSharedObjectURL', payload);
  },
  touch(urls) {
    requireHostProxy('objectUrls.touch').invokeVoid('touchSharedObjectURLs', urls);
  },
  updatePins(updates) {
    requireHostProxy('objectUrls.updatePins').invokeVoid('updateObjectURLPins', updates);
  }
});

export default objectUrls;
