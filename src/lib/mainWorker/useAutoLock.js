import accumulate from '@helpers/array/accumulate';
import DEBUG from '@config/debug';
import commonStateStorage from '@lib/commonStateStorage';

export const useAutoLock = ({getPort, getIsLocked, onLock}) => {
  const timerHost = typeof self === 'undefined' ? globalThis : self;
  const uninteruptableActivitiesMap = new Map();
  let areAllIdle = false;
  let uninteruptableActivities = 0;
  let autoLockTimeout;
  let revision = 0;
  let disposed = false;

  const clearTimeout = () => {
    if(autoLockTimeout !== undefined) {
      timerHost.clearTimeout(autoLockTimeout);
      autoLockTimeout = undefined;
    }
  };

  const schedule = async() => {
    const currentRevision = ++revision;
    clearTimeout();
    const settings = await commonStateStorage.get('settings', false);
    if(disposed || currentRevision !== revision) {
      return;
    }

    const passcode = settings?.passcode;
    const passcodeEnabled = !!passcode?.enabled;
    const timeoutMins = passcode?.autoLockTimeoutMins || null;
    if(!timeoutMins || !passcodeEnabled || !areAllIdle || uninteruptableActivities > 0 || getIsLocked()) {
      return;
    }

    autoLockTimeout = timerHost.setTimeout(() => {
      autoLockTimeout = undefined;
      if(!areAllIdle || getIsLocked()) {
        return;
      }

      onLock();
    }, timeoutMins * 1000 * 60);
  };

  const updateActivities = () => {
    uninteruptableActivities = accumulate(Array.from(uninteruptableActivitiesMap.values()).map((set) => set.size), 0);
    if(DEBUG) {
      const activities = Object.fromEntries(Array.from(uninteruptableActivitiesMap.entries()).map(([, value], index) => [index, Array.from(value.values())]));
      getPort().invokeVoid('log', activities);
    }
    void schedule();
  };

  return {
    dispose() {
      if(disposed) {
        return;
      }

      disposed = true;
      revision++;
      clearTimeout();
      uninteruptableActivitiesMap.clear();
    },
    toggleUninteruptableActivity(source, activity, active) {
      if(!uninteruptableActivitiesMap.has(source)) {
        uninteruptableActivitiesMap.set(source, new Set());
      }

      const activities = uninteruptableActivitiesMap.get(source);
      if(active) {
        activities.add(activity);
      }
      else {
        activities.delete(activity);
      }
      updateActivities();
    },
    removeTab(source) {
      if(uninteruptableActivitiesMap.delete(source)) {
        updateActivities();
      }
    },
    setAreAllIdle(value) {
      areAllIdle = typeof value === 'function' ? value(areAllIdle) : value;
      void schedule();
    }
  };
};
