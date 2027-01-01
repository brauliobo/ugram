import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
import {fireMessageEffect} from '@components/chat/messageRender';
import backend from '@backend';

export default function createComposerSelectedEffectRenderer() {
  const availableEffectsPromise = backend.reactions.getAvailableEffects();

  return async function renderSelectedEffect(effect, middleware) {
    const availableEffects = await availableEffectsPromise;
    const availableEffect = availableEffects.find((item) => item.id === effect);
    if(!availableEffect) {
      return;
    }

    const element = document.createElement('div');
    element.classList.add('btn-send-effect');
    const loadPromises = [];

    wrapSticker({
      doc: await backend.files.getDocument(backend.model.message.effectDetails(availableEffect).staticIconDocId),
      div: element,
      middleware,
      loadPromises,
      width: 20,
      height: 20
    });
    await Promise.all(loadPromises);
    if(!middleware()) {
      return;
    }

    fireMessageEffect({
      isOut: true,
      effectId: effect,
      element,
      middleware
    });

    return element;
  };
}
