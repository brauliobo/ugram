import {ignoreMiddlewareError} from '@helpers/middleware';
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
    const doc = await backend.files.getDocument(backend.model.message.effectDetails(availableEffect).staticIconDocId);
    if(!middleware()) return;

    await wrapSticker({
      doc,
      div: element,
      middleware,
      width: 20,
      height: 20
    }).then(({render}) => render).catch(ignoreMiddlewareError);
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
