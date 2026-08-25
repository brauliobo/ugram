import {getMiddleware} from '@helpers/middleware';
import {reconcilePeers} from '@stores/peers';
import {createPeerSelectorController} from '@components/vueTabs/peerSelectorController';

export function seedPeer(peerId, title, options = {}) {
  reconcilePeers({
    [peerId]: peerId > 0 ? {
      _: 'user',
      first_name: title,
      id: peerId,
      pFlags: options.pFlags || {},
      status: options.status
    } : {
      _: 'channel',
      id: Math.abs(peerId),
      pFlags: {megagroup: true, ...(options.pFlags || {})},
      title
    }
  });
}

export function createTrackedControllerFactory(state) {
  return (options) => {
    const controller = createPeerSelectorController(options);
    const destroy = controller.destroy;
    let destroyed = false;
    controller.destroy = () => {
      if(destroyed) return;
      destroyed = true;
      state.selectorDestroyed++;
      destroy();
    };
    return controller;
  };
}

export function createE2eTab(host, state, managers = {}) {
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  const middleware = getMiddleware();
  host.append(target, header, content, title);
  return {
    middleware,
    tab: {
      close: () => {
        state.closed++;
        return true;
      },
      container: host,
      content,
      header,
      managers,
      middleware: middleware.get(),
      slider: {},
      title
    },
    target
  };
}
