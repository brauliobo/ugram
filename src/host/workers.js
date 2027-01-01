import Modes from '@config/modes';
import {getServiceMessagePort, requireHostProxy, subscribeTargetEvent} from '@/host/runtime';

export const workers = Object.freeze({
  clearInterval(intervalId) {
    return requireHostProxy('workers.clearInterval').clearInterval(intervalId);
  },
  async collectLogs(timeout = 5000) {
    const proxy = requireHostProxy('workers.collectLogs');
    const entries = [];
    if(!Modes.noWorker) {
      try {
        const workerLogs = await proxy.invoke('getLogs', undefined, undefined, undefined, undefined, timeout);
        if(workerLogs?.length) {
          entries.push(...workerLogs);
        }
      } catch(err) {
        console.error('[logs] failed to collect worker logs:', err);
      }
    }
    if(!Modes.noServiceWorker) {
      const servicePort = getServiceMessagePort('workers.collectLogs');
      if(servicePort) {
        try {
          const swLogs = await servicePort.invoke('getLogs', undefined, undefined, undefined, undefined, timeout);
          if(swLogs?.length) {
            entries.push(...swLogs);
          }
        } catch(err) {
          console.error('[logs] failed to collect service worker logs:', err);
        }
      }
    }
    return entries;
  },
  onDownloadRegistered(listener) {
    const servicePort = getServiceMessagePort('workers.onDownloadRegistered');
    return servicePort ? subscribeTargetEvent(servicePort, 'downloadRegistered', listener) : () => {};
  },
  peekHasServiceWorkerDownloads() {
    return Boolean(getServiceMessagePort('workers.peekHasServiceWorkerDownloads'));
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
