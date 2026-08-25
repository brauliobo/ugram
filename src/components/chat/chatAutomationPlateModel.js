import isSameUserId from '@helpers/isSameUserId';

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
      const botId = settings?.business_bot_id;
      if(!peerId.isUser() || !botId)
        return unset;
      return () => {
        ++generation;
        update({
          peerId,
          botId,
          paused: !!settings.pFlags?.business_bot_paused,
          canReply: !!settings.pFlags?.business_bot_can_reply,
          manageUrl: settings.business_bot_manage_url,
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
        await options.managers.appBusinessManager.toggleConnectedBotPaused(
          previous.peerId,
          paused,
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
        await options.managers.appBusinessManager.disablePeerConnectedBot(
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
          options.managers.appProfileManager.refreshPeerSettings(openPeerId).catch(() => {});
        return;
      }
      const peerId = state.peerId;
      if(!botId || !isSameUserId(state.botId, botId))
        unset();
      options.managers.appProfileManager.refreshPeerSettingsIfNeeded(peerId).catch(() => {});
    },
    dispose() {
      disposed = true;
      ++generation;
      listeners.clear();
    }
  };
}
