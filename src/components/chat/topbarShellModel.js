export function getTopbarIdentity(chat) {
  return [
    chat.peerId || 0,
    chat.threadId || 0,
    chat.monoforumThreadId || 0,
    chat.type
  ].join(':');
}

export function createAsyncVerificationGuard(getIdentity) {
  let generation = 0;

  return {
    invalidate() {
      generation++;
    },
    async verify(buttons) {
      const currentGeneration = ++generation;
      const identity = getIdentity();
      const results = await Promise.all(buttons.map(async(button) => ({
        button,
        result: await button.verify()
      })));

      if(currentGeneration !== generation || identity !== getIdentity()) {
        return;
      }

      results.forEach(({button, result}) => {
        button.element?.classList.toggle('hide', !result);
      });
    }
  };
}

export function createTopbarShellModel(actions) {
  return {
    activateBack: actions.activateBack,
    activateProfile: actions.activateProfile
  };
}
