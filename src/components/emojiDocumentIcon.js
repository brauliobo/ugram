import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import backend from '@backend';

function renderSticker(options) {
  const middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();
  const animate = !options.dontAnimate;
  options.container.replaceChildren();
  wrapSticker({
    doc: options.doc,
    div: options.container,
    group: 'none',
    width: options.size,
    height: options.size,
    play: animate,
    loop: animate,
    withThumb: false,
    middleware,
    textColor: options.color
  }).then(async(promise) => {
    const attribute = options.doc.attributes.find((entry) => entry._ === 'documentAttributeCustomEmoji');
    if(!attribute?.pFlags?.text_color || !middleware()) return;
    const player = await promise.render?.catch(() => undefined);
    if(player instanceof LottiePlayer && middleware()) player.setColor(options.color, true);
  }).catch(() => {
    if(middleware()) options.onFail?.();
  });
  return () => middlewareHelper.destroy();
}

export default function EmojiDocumentIcon(props = {}) {
  const container = document.createElement('div');
  if(props.class) container.className = props.class;
  let dispose = () => {};
  let disposed = false;
  Promise.resolve(backend.stickers.getCustomEmojiDocument(props.docId)).then((doc) => {
    if(disposed) return;
    if(!doc) {
      props.onFail?.();
      return;
    }
    dispose = renderSticker({
      container,
      doc,
      color: props.color,
      size: props.size,
      dontAnimate: props.dontAnimate,
      onFail: props.onFail
    });
  }).catch(() => props.onFail?.());
  container.dispose = () => {
    disposed = true;
    dispose();
  };
  return container;
}
