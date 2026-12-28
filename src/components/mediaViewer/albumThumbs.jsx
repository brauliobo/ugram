import {createMemo, createSignal, For, onCleanup, Show} from 'solid-js';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import PhotoTsx from '@components/wrappers/photoTsx';
import VideoTsx from '@components/wrappers/videoTsx';
import mediaSizes from '@helpers/mediaSizes';
import windowSize from '@helpers/windowSize';
import classNames from '@helpers/string/classNames';
import I18n from '@lib/langPack';
import styles from '@components/mediaViewer/albumThumbs.module.scss';

export const ALBUM_THUMBS_CLASSNAME = 'media-viewer-album-thumbs';

// * tdesktop's GroupThumbs (80px thumbs, 56 wide, up to 160 for the current one, 6px apart and 15px around
// * the current one), brought to the web viewer's scale; handhelds get iOS's denser strip
export const ALBUM_THUMBS_DESKTOP = {height: 48, width: 34, maxWidth: 96, gap: 4, gapCurrent: 10, box: 72};
export const ALBUM_THUMBS_MOBILE = {height: 36, width: 24, maxWidth: 72, gap: 2, gapCurrent: 8, box: 52};

export function getAlbumThumbsHeight() {
  return (mediaSizes.isMobile ? ALBUM_THUMBS_MOBILE : ALBUM_THUMBS_DESKTOP).box;
}

function getMediaAspect(media, size) {
  const {w, h} = media._ === 'document' && media.w && media.h ? media : (size || {});
  return w && h ? w / h : 1;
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
  const [isMobile, setIsMobile] = createSignal(mediaSizes.isMobile);
  const onScreenChange = () => setIsMobile(mediaSizes.isMobile);
  mediaSizes.addEventListener('changeScreen', onScreenChange);
  onCleanup(() => mediaSizes.removeEventListener('changeScreen', onScreenChange));

  const sizes = () => isMobile() ? ALBUM_THUMBS_MOBILE : ALBUM_THUMBS_DESKTOP;

  const thumbs = createMemo(() => {
    const {height, maxWidth} = sizes();
    return props.items().map((item) => {
      const size = choosePhotoSize(item.media, maxWidth, height);
      return {
        size,
        // * how wide the thumb is when it is current: its own shape, kept within the bounds
        fullWidth: Math.round(height * getMediaAspect(item.media, size))
      };
    });
  });

  const layout = createMemo(() => {
    return computeAlbumThumbsLayout(thumbs().map((thumb) => thumb.fullWidth), props.current(), sizes());
  });

  // * like tdesktop, only the thumbs that fit on the screen: an Instant View page can carry dozens
  const visible = createMemo(() => {
    const {width, maxWidth, gap, gapCurrent} = sizes();
    const perSide = Math.max(1, Math.ceil((windowSize.width / 2 - maxWidth / 2 - gapCurrent) / (width + gap)));
    const current = props.current();
    return props.items().filter((_, index) => Math.abs(index - current) <= perSide);
  });
  const indexes = createMemo(() => new Map(props.items().map((item, index) => [item, index])));

  // * one native listener: a click on an image that reaches the viewer closes it
  const onClick = (e) => {
    e.stopPropagation();
    const button = e.target.closest('[data-index]');
    if(!button) {
      return;
    }

    const index = +button.dataset.index;
    if(index !== props.current()) {
      props.onSelect(index);
    }
  };

  return (
    <Show when={props.items().length > 1}>
      <div
        class={styles.strip}
        style={{
          'height': `${sizes().box}px`,
          '--thumb-height': `${sizes().height}px`
        }}
        role="group"
        aria-label={I18n.format('AttachAlbum', true)}
        on:click={onClick}
      >
        <div class={styles.track}>
          <For each={visible()}>
            {(item) => {
              const index = () => indexes().get(item);
              const isCurrent = () => index() === props.current();
              // * an image sent as a file is drawn as a photo
              const isVideo = item.media._ === 'document' && (
                ['video', 'gif'].includes(item.media.type) ||
                !!item.media.mime_type?.startsWith('video/')
              );
              return (
                <button
                  type="button"
                  class={classNames(styles.thumb, isCurrent() && styles.isCurrent)}
                  style={{
                    'width': `${layout().widths[index()]}px`,
                    'transform': `translateX(${layout().lefts[index()]}px)`
                  }}
                  data-index={index()}
                  aria-current={isCurrent() ? 'true' : undefined}
                  aria-label={
                    I18n.format(isVideo ? 'AttachVideo' : 'AttachPhoto', true) + ', ' +
                    I18n.format('Of', true, [index() + 1, props.items().length])
                  }
                >
                  {isVideo ? (
                    <VideoTsx
                      class={styles.media}
                      doc={item.media}
                      message={item.message}
                      boxWidth={0}
                      boxHeight={0}
                      onlyPreview
                      withoutPreloader
                      noPlayButton
                      photoSize={thumbs()[index()]?.size}
                    />
                  ) : (
                    <PhotoTsx
                      class={styles.media}
                      photo={item.media}
                      message={item.message}
                      boxWidth={0}
                      boxHeight={0}
                      withoutPreloader
                      noBlur
                      size={thumbs()[index()]?.size}
                    />
                  )}
                </button>
              );
            }}
          </For>
        </div>
      </div>
    </Show>
  );
}
