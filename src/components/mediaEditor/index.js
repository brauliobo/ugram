import {getOverlayRoot} from '@helpers/appWindow';
import {mountVueRegion, VueRegionMode} from '@/vue';
import MediaEditorRoot from '@/vue/mediaEditor/MediaEditorRoot.vue';
import {createMediaEditorProductionServices} from '@components/mediaEditor/productionServices';
import {createMediaEditorProductionSession} from '@components/mediaEditor/productionSession';
import {snapToViewport} from '@components/mediaEditor/utils';

export function openMediaEditorFromMedia({source, rect, animatedCanvasSize, ...props}) {
  const spawnedAnimatedImage = spawnAnimatedImage({animatedCanvasSize, rect, source});
  return openMediaEditor({
    ...props,
    onCanvasReady: async canvas => {
      await spawnedAnimatedImage.animateToNewCenter(canvas.getBoundingClientRect());
    },
    onImageRendered: async() => {
      await removeWithFade(spawnedAnimatedImage.imageCanvas);
    }
  });
}

export function openMediaEditorFromMediaNoAnimation({source, animatedCanvasSize, ...props}) {
  let spawnedImageCanvas;
  return openMediaEditor({
    ...props,
    onCanvasReady: async canvas => {
      spawnedImageCanvas = spawnImageCanvas({
        animatedCanvasSize,
        rect: snapToRect(animatedCanvasSize, canvas.getBoundingClientRect()),
        source
      });
      await fadeIn(spawnedImageCanvas.imageCanvas);
    },
    onImageRendered: async() => {
      if(spawnedImageCanvas) await removeWithFade(spawnedImageCanvas.imageCanvas);
    }
  });
}

export function openMediaEditorFromMediaRaw(props) {
  return openMediaEditor({...props, onCanvasReady: async() => {}, onImageRendered: () => {}});
}

export function openMediaEditor(props) {
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'media-editor';
  getOverlayRoot().append(host);
  const services = createMediaEditorProductionServices(props.managers);
  let mountHandle;
  const session = createMediaEditorProductionSession({
    ...props,
    onClose(hasGif) {
      props.onClose(hasGif);
      mountHandle?.unmount();
      host.remove();
    }
  }, services);
  try {
    mountHandle = mountVueRegion({
      component: MediaEditorRoot,
      mode: VueRegionMode.PURE_VAPOR,
      props: {session},
      target: host
    });
  } catch(error) {
    session.dispose();
    host.remove();
    throw error;
  }
  return {
    close: () => session.chromeController.cancel(),
    session,
    unmount() {
      mountHandle.unmount();
      host.remove();
    }
  };
}

function spawnAnimatedImage({rect, source, animatedCanvasSize}) {
  const {imageCanvas, centerLeft, centerTop} = spawnImageCanvas({animatedCanvasSize, rect, source});
  const [sourceWidth, sourceHeight] = animatedCanvasSize;
  return {
    imageCanvas,
    async animateToNewCenter(rect) {
      const canvasCenterLeft = rect.left + rect.width / 2;
      const canvasCenterTop = rect.top + rect.height / 2;
      const leftDiff = canvasCenterLeft - centerLeft;
      const topDiff = canvasCenterTop - centerTop;
      const [newWidth, newHeight] = snapToViewport(sourceWidth / sourceHeight, rect.width, rect.height);
      await imageCanvas.animate({
        height: `${newHeight}px`,
        transform: `translate(calc(-50% + ${leftDiff}px), calc(-50% + ${topDiff}px))`,
        width: `${newWidth}px`
      }, {
        duration: 200,
        easing: 'ease-in-out',
        fill: 'forwards'
      }).finished;
    }
  };
}

function spawnImageCanvas({source, rect, animatedCanvasSize}) {
  const imageCanvas = document.createElement('canvas');
  [imageCanvas.width, imageCanvas.height] = animatedCanvasSize;
  imageCanvas.getContext('2d').drawImage(source, 0, 0, imageCanvas.width, imageCanvas.height);
  const centerLeft = rect.left + rect.width / 2;
  const centerTop = rect.top + rect.height / 2;
  Object.assign(imageCanvas.style, {
    height: `${rect.height}px`,
    left: `${centerLeft}px`,
    objectFit: 'cover',
    position: 'fixed',
    top: `${centerTop}px`,
    transform: 'translate(-50%, -50%)',
    width: `${rect.width}px`,
    zIndex: 1000
  });
  document.body.append(imageCanvas);
  return {centerLeft, centerTop, imageCanvas};
}

async function fadeIn(imageCanvas) {
  await imageCanvas.animate({opacity: [0, 1]}, {
    duration: 200,
    easing: 'ease-in-out',
    fill: 'forwards'
  }).finished;
}

async function removeWithFade(imageCanvas) {
  await imageCanvas.animate({opacity: [1, 0]}, {
    duration: 400,
    easing: 'ease-in',
    fill: 'forwards'
  }).finished;
  imageCanvas.remove();
}

function snapToRect(size, rect) {
  const [sourceWidth, sourceHeight] = size;
  const [width, height] = snapToViewport(sourceWidth / sourceHeight, rect.width, rect.height);
  return {
    height,
    left: rect.left + rect.width / 2 - width / 2,
    top: rect.top + rect.height / 2 - height / 2,
    width
  };
}
