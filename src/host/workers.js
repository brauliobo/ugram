import {requireHostProxy, subscribeTargetEvent} from '@/host/runtime';

export const workers = Object.freeze({
  clearInterval(intervalId) {
    return requireHostProxy('workers.clearInterval').clearInterval(intervalId);
  },
  onDownloadRegistered(listener) {
    return subscribeTargetEvent(
      requireHostProxy('workers.onDownloadRegistered').serviceMessagePort,
      'downloadRegistered',
      listener
    );
  },
  peekHasServiceWorkerDownloads() {
    return Boolean(requireHostProxy('workers.peekHasServiceWorkerDownloads').serviceMessagePort);
  },
  peekIsServiceWorkerOnline() {
    return requireHostProxy('workers.peekIsServiceWorkerOnline').isServiceWorkerOnline();
  },
  pingServiceWorker() {
    return requireHostProxy('workers.pingServiceWorker').pingServiceWorkerWithIframe();
  },
  registerThreaded(options) {
    return requireHostProxy('workers.registerThreaded').registerThreadedWorker(options);
  },
  sendEnvironment() {
    return requireHostProxy('workers.sendEnvironment').sendEnvironment();
  },
  setInterval(callback, ms) {
    return requireHostProxy('workers.setInterval').setInterval(callback, ms);
  },
  setUninterruptibleActivity(payload) {
    requireHostProxy('workers.setUninterruptibleActivity').invokeVoid('toggleUninteruptableActivity', payload);
  },
  toggleStreamInUse(payload) {
    requireHostProxy('workers.toggleStreamInUse').serviceMessagePort.invokeVoid('toggleStreamInUse', payload);
  }
});

export default workers;
