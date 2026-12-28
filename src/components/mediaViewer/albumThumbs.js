import {reactive} from 'vue';
import {createEffect, createRoot, getOwner, onCleanup} from 'solid-js';
import {mountVueRegion} from '@/vue';
import AlbumThumbsVue from '@components/mediaViewer/AlbumThumbs.vue';
import mediaSizes from '@helpers/mediaSizes';

export const ALBUM_THUMBS_CLASSNAME = 'media-viewer-album-thumbs';

// * tdesktop's GroupThumbs (80px thumbs, 56 wide, up to 160 for the current one, 6px apart and 15px around
// * the current one), brought to the web viewer's scale; handhelds get iOS's denser strip
export const ALBUM_THUMBS_DESKTOP = {height: 48, width: 34, maxWidth: 96, gap: 4, gapCurrent: 10, box: 72};
export const ALBUM_THUMBS_MOBILE = {height: 36, width: 24, maxWidth: 72, gap: 2, gapCurrent: 8, box: 52};

export function getAlbumThumbsHeight() {
  return (mediaSizes.isMobile ? ALBUM_THUMBS_MOBILE : ALBUM_THUMBS_DESKTOP).box;
}

export function computeAlbumThumbsLayout(fullWidths, current, sizes = ALBUM_THUMBS_DESKTOP) {
  const {width, maxWidth, gap, gapCurrent} = sizes;
  const widths = fullWidths.map((fullWidth, index) => {
    return index === current ? Math.min(maxWidth, Math.max(width, fullWidth)) : width;
  });
  const getGap = (index) => index === current || index + 1 === current ? gapCurrent : gap;

  const lefts = new Array(widths.length);
  if(widths.length) {
    lefts[current] = -widths[current] / 2;
    for(let i = current - 1; i >= 0; --i) {
      lefts[i] = lefts[i + 1] - getGap(i) - widths[i];
    }

    for(let i = current + 1; i < widths.length; ++i) {
      lefts[i] = lefts[i - 1] + widths[i - 1] + getGap(i - 1);
    }
  }

  return {widths, lefts};
}

/**
 * The album's thumbnails under the media: the current one wide, centered, the others narrow slices of
 * theirs; a click on one opens it. Switching slides the row and widens the new current thumb at once.
 */
export default function AlbumThumbs(props) {
  const host = document.createElement('div');
  host.style.display = 'contents';

  const readItems = () => (typeof props.items === 'function' ? props.items() : props.items) || [];
  const readCurrent = () => (typeof props.current === 'function' ? props.current() : props.current) || 0;

  const state = reactive({
    items: readItems(),
    current: readCurrent()
  });

  const mounted = mountVueRegion({
    component: AlbumThumbsVue,
    target: host,
    props: {
      state,
      onSelect: props.onSelect,
      desktopSizes: ALBUM_THUMBS_DESKTOP,
      mobileSizes: ALBUM_THUMBS_MOBILE,
      computeLayout: computeAlbumThumbsLayout
    }
  });

  const syncState = () => {
    state.items = readItems();
    state.current = readCurrent();
  };

  if(getOwner()) {
    createEffect(syncState);
    onCleanup(() => {
      mounted.unmount();
    });
  } else {
    const disposeRoot = createRoot((dispose) => {
      createEffect(syncState);
      return dispose;
    });
    host.dispose = () => {
      disposeRoot();
      mounted.unmount();
    };
  }

  return host;
}
