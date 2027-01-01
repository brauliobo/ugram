import backend from '@backend';
import {EmojiGroupKind, StickerSetRefKind} from '@backend/model';
import appNavigationController from '@components/appNavigationController';
import {i18n} from '@lib/langPack';
import overlayCounter from '@helpers/overlayCounter';

const text = key => i18n(key).textContent;

const ratioLabels = {
  '1x1': '1:1',
  '2x3': '2:3',
  '3x2': '3:2',
  '3x4': '3:4',
  '4x3': '4:3',
  '4x5': '4:5',
  '5x4': '5:4',
  '5x7': '5:7',
  '7x5': '7:5',
  '9x16': '9:16',
  '16x9': '16:9',
  free: text('MediaEditor.Free'),
  original: text('MediaEditor.Original')
};

export function createMediaEditorLabels() {
  return {
    add: text('Add'),
    cancel: text('Cancel'),
    canvas: text('Edit'),
    done: text('Done'),
    error: 'Error',
    image: 'Photo',
    paint: text('MediaEditor.Brushes.Brush'),
    playback: {
      cover: 'Cover frame',
      mute: 'Mute',
      pause: 'Pause',
      play: 'Play',
      seek: 'Seek',
      timeline: 'Video',
      trimEnd: 'End',
      trimStart: text('Start'),
      unmute: 'Unmute'
    },
    scene: {
      actions: 'Actions',
      crop: 'Crop',
      delete: text('Delete'),
      duplicate: text('Copy'),
      flip: 'Flip',
      flipImage: 'Flip',
      resize: 'Resize',
      rotate: 'Rotate',
      rotation: 'Rotation',
      scene: text('Edit'),
      sticker: 'Sticker',
      text: 'Text'
    },
    tabs: {
      adjustments: text('Edit'),
      brush: text('MediaEditor.Tool'),
      crop: 'Crop',
      label: text('Edit'),
      stickers: text('Stickers'),
      text: 'Text'
    },
    title: text('Edit'),
    tools: {
      adjustments: {
        brightness: text('MediaEditor.Adjustments.Brightness'),
        contrast: text('MediaEditor.Adjustments.Contrast'),
        enhance: text('MediaEditor.Adjustments.Enhance'),
        fade: text('MediaEditor.Adjustments.Fade'),
        grain: text('MediaEditor.Adjustments.Grain'),
        highlights: text('MediaEditor.Adjustments.Highlights'),
        quality: text('Quality'),
        saturation: text('MediaEditor.Adjustments.Saturation'),
        shadows: text('MediaEditor.Adjustments.Shadows'),
        sharpen: text('MediaEditor.Adjustments.Sharpen'),
        vignette: text('MediaEditor.Adjustments.Vignette'),
        warmth: text('MediaEditor.Adjustments.Warmth')
      },
      brush: {
        brushes: {
          arrow: text('MediaEditor.Brushes.Arrow'),
          blur: text('MediaEditor.Brushes.Blur'),
          brush: text('MediaEditor.Brushes.Brush'),
          eraser: text('MediaEditor.Brushes.Eraser'),
          neon: text('MediaEditor.Brushes.Neon'),
          pen: text('MediaEditor.Brushes.Pen')
        },
        color: 'Color',
        size: text('MediaEditor.Size'),
        tool: text('MediaEditor.Tool')
      },
      crop: {
        aspectRatio: text('MediaEditor.AspectRatio'),
        flip: 'Flip',
        ratios: ratioLabels,
        rotate: 'Rotate',
        transform: text('Edit')
      },
      stickers: {
        add: text('Add'),
        error: 'Error',
        loading: text('Loading'),
        recent: text('MediaEditor.RecentlyUsed'),
        search: text('Search'),
        set: text('Stickers'),
        sets: text('Stickers')
      },
      text: {
        add: text('Add'),
        alignment: 'Alignment',
        alignments: {center: 'Center', left: 'Left', right: 'Right'},
        color: 'Color',
        font: text('MediaEditor.Font'),
        fonts: {
          bubbles: text('MediaEditor.Fonts.RubikBubbles'),
          chewy: text('MediaEditor.Fonts.Chewy'),
          courier: text('MediaEditor.Fonts.CourierPrime'),
          fugaz: text('MediaEditor.Fonts.FugazOne'),
          playwrite: text('MediaEditor.Fonts.Playwrite'),
          roboto: text('MediaEditor.Fonts.Roboto'),
          sedan: text('MediaEditor.Fonts.Sedan'),
          suez: text('MediaEditor.Fonts.SuezOne')
        },
        size: text('MediaEditor.Size'),
        style: 'Style',
        styles: {background: 'Background', normal: 'Normal', outline: 'Outline'}
      }
    },
    undo: text('Undo'),
    redo: text('KeyboardShortcuts.Action.Redo')
  };
}

export function createMediaEditorProductionServices() {
  return {
    async confirmDiscard() {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      return await confirmationPopup({
        button: {text: text('Discard')},
        description: text('MediaEditor.DiscardWarning'),
        title: text('MediaEditor.DiscardChanges')
      });
    },
    direction: document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr',
    labels: createMediaEditorLabels(),
    navigation: {
      push(onPop) {
        const item = {onPop, type: 'popup'};
        appNavigationController.pushItem(item);
        return () => appNavigationController.removeItem(item);
      }
    },
    overlay: {
      setActive(active) {
        overlayCounter.isDarkOverlayActive = active;
      }
    },
    stickers: {
      loadGroup: group => backend.model.peer.emojiGroupKind(group) === EmojiGroupKind.PREMIUM ?
        backend.stickers.getPremiumStickers() :
        backend.stickers.getStickersByEmoticon({emoticon: group?.emoticons || [], includeServerStickers: true}),
      loadRecent: () => backend.stickers.getRecentStickersStickers(),
      loadSet: set => backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set})),
      async loadSets() {
        const [stickers, masks] = await Promise.all([backend.stickers.getAllStickers(), backend.stickers.getMaskPacks()]);
        return [...stickers.sets, ...masks.sets];
      },
      search: query => backend.stickers.searchStickers(query)
    }
  };
}
