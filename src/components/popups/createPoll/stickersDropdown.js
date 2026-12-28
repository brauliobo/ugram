import {EmoticonsDropdown} from '@components/emoticonsDropdown';
import StickersTab from '@components/emoticonsDropdown/tabs/stickers';
import rootScope from '@lib/rootScope';
import findUpTag from '@helpers/dom/findUpTag';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import {getOverlayRoot} from '@helpers/appWindow';
import styles from '@components/emojiDropdownButton.module.scss';

const createStickersDropdown = ({pivot, onStickerClick, onEmoticonsDropdown, ...rest}) => {
  const stickersTab = new StickersTab(rootScope.managers);
  const emoticonsDropdown = new EmoticonsDropdown({
    tabsToRender: [stickersTab],
    customParentElement: getOverlayRoot,
    getOpenPosition: () => {
      const rect = pivot.getBoundingClientRect();
      const cloned = cloneDOMRect(rect);
      cloned.top = rect.bottom + 8;
      return cloned;
    },
    ...rest
  });

  // Override the default media click handler from StickersTab so callers
  // receive the picked sticker instead of it being sent through chatInput.
  emoticonsDropdown.onMediaClick = async(e) => {
    const target = findUpTag(e.target, 'DIV');
    if(!target) return false;
    const docId = target.dataset.docId;
    if(!docId) return false;
    onStickerClick({docId, target});
    emoticonsDropdown.toggle(false);
    return true;
  };

  emoticonsDropdown.getElement().classList.add(styles.EmoticonsDropdown);
  emoticonsDropdown.setTextColor('primary-text-color');
  onEmoticonsDropdown?.(emoticonsDropdown);

  // Open immediately when the dropdown is created.
  emoticonsDropdown.toggle(true);

  let disposed = false;
  const dispose = () => {
    if(disposed) return;
    disposed = true;
    emoticonsDropdown.hideAndDestroy();
  };

  return {emoticonsDropdown, dispose};
};

/**
 * Returns a setter that opens a stickers dropdown anchored to the supplied pivot element.
 * Pass `null` (or any falsy value) to close the dropdown.
 */
export const useStickersDropdown = ({onStickerClick, ...rest}) => {
  let current;
  const cleanup = () => {
    current?.dispose();
    current = undefined;
  };

  return (pivotEl) => {
    cleanup();
    if(!pivotEl) return;
    const instance = createStickersDropdown({pivot: pivotEl, onStickerClick, ...rest});
    current = instance;
    instance.emoticonsDropdown.addEventListener('close', () => {
      if(current === instance) {
        cleanup();
      }
    }, {once: true});
  };
};

export default createStickersDropdown;
