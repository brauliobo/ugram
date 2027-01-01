/**
 * Minimal `navigator.serviceWorker` fake for integration tests in jsdom: registers a controller
 * and answers the app's `hello` handshake with a `MessageChannel` port so `IS_LIVE_STREAM_SUPPORTED`
 * and `ServiceMessagePort` initialization behave as in a browser.
 */
export function installServiceWorker() {
  const listeners = new Map();
  const dispatched = [];
  let seq = 1;

  const target = new EventTarget();
  const emitToPage = (data, ports = []) => {
    const event = new MessageEvent('message', {data, ports, origin: location.origin});
    target.dispatchEvent(event);
  };

  const handleTask = (task) => {
    if(!task || typeof task !== 'object') {
      return;
    }
    if(task.type === 'batch' && Array.isArray(task.payload)) {
      task.payload.forEach(handleTask);
      return;
    }
    if(task.type !== 'invoke' || !task.payload) {
      return;
    }
    const {type, payload} = task.payload;
    dispatched.push({type, payload});
    if(type === 'hello') {
      const {port1, port2} = new MessageChannel();
      port1.start();
      port2.start();
      emitToPage({type: 'invoke', id: seq++, payload: {type: 'port', void: true}}, [port2]);
      return;
    }
    const callbacks = listeners.get(type);
    callbacks?.forEach((cb) => cb(payload));
    if(!task.payload.void && task.id !== undefined) {
      emitToPage({type: 'result', id: seq++, payload: {taskId: task.id, result: undefined}});
    }
  };

  const controller = {
    state: 'activated',
    scriptURL: `${location.origin}/sw.js`,
    postMessage(data) {
      queueMicrotask(() => handleTask(data));
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const registration = {
    active: controller,
    installing: null,
    waiting: null,
    scope: './',
    unregister: () => Promise.resolve(true),
    addEventListener() {},
    removeEventListener() {}
  };

  const serviceWorker = {
    controller,
    ready: Promise.resolve(registration),
    register: () => Promise.resolve(registration),
    getRegistrations: () => Promise.resolve([registration]),
    getRegistration: () => Promise.resolve(registration),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    dispatched,
    onTask(type, callback) {
      let set = listeners.get(type);
      if(!set) {
        listeners.set(type, set = new Set());
      }
      set.add(callback);
      return () => set.delete(callback);
    },
    emitEvent(type, payload) {
      emitToPage({type: 'invoke', id: seq++, payload: {type, payload, void: true}});
    }
  };

  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: serviceWorker
  });
  return serviceWorker;
}
