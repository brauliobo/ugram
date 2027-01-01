import isSameUserId from '@helpers/isSameUserId';
import {getCachedPeerSettings} from '@stores/chatQueries';
import backend from '@backend';

export function createChatAutomationPlateController(options) {
  const listeners = new Set();
  let state = {hidden: true, busy: false};
  let generation = 0;
  let disposed = false;

  const snapshot = () => ({...state});
  const emit = () => {
    if(disposed)
      return;
    const next = snapshot();
    listeners.forEach((listener) => listener(next));
  };
  const update = (next) => {
    const previousHidden = state.hidden;
    state = typeof next === 'function' ? next(state) : next;
    emit();
    if(previousHidden !== state.hidden)
      options.onVisibilityChange?.(!state.hidden);
  };
  const unset = () => {
    ++generation;
    update({hidden: true, busy: false});
  };

  return {
    getSnapshot: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    set(peerId, settings) {
      const connected = peerId.isUser() ? backend.model.peer.connectedBot(settings) : undefined;
      if(!connected)
        return unset;
      return () => {
        ++generation;
        update({
          peerId,
          botId: connected.peerId.toUserId(),
          paused: backend.model.peer.isBusinessBotPaused(settings),
          canReply: backend.model.peer.isBusinessBotCanReply(settings),
          manageUrl: connected.manageUrl,
          hidden: false,
          busy: false
        });
      };
    },
    unset,
    async togglePaused() {
      if(!state.botId || state.busy)
        return;
      const previous = state;
      const requestGeneration = generation;
      const paused = !previous.paused;
      update({...previous, paused, canReply: !paused, busy: true});
      try {
        await backend.business.toggleConnectedBotPaused({
          peerId: previous.peerId,
          paused,
          expectedBotId: previous.botId
        });
      } catch{
        if(generation === requestGeneration)
          update(previous);
      } finally {
        if(generation === requestGeneration)
          update((current) => ({...current, busy: false}));
      }
    },
    openManage() {
      if(state.manageUrl)
        options.navigation.openUrl(state.manageUrl);
    },
    async remove() {
      if(!state.botId || state.busy)
        return;
      const previous = state;
      const requestGeneration = generation;
      update({hidden: true, busy: true});
      try {
        await backend.business.disablePeerConnectedBot(
          previous.peerId,
          previous.botId
        );
      } catch{
        if(generation === requestGeneration)
          update(previous);
      } finally {
        if(generation === requestGeneration)
          update((current) => ({...current, busy: false}));
      }
    },
    handleConnectedBotUpdate(botId, openPeerId) {
      if(!state.botId) {
        if(!state.busy && botId && openPeerId?.isUser())
          backend.profile.getPeerSettings({peerId: openPeerId, fresh: true}).catch(() => {});
        return;
      }
      const peerId = state.peerId;
      if(!botId || !isSameUserId(state.botId, botId))
        unset();
      if(getCachedPeerSettings(peerId))
        backend.profile.getPeerSettings({peerId, fresh: true}).catch(() => {});
    },
    dispose() {
      disposed = true;
      ++generation;
      listeners.clear();
    }
  };
}
