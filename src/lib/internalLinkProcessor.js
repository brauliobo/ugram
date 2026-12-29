import {toastNew} from '@components/toast';
import {MOUNT_CLASS_TO} from '@config/debug';
import {INTERNAL_LINK_TYPE} from '@lib/internalLink';
import namedPromises from '@helpers/namedPromises';
import {createLinkHandlers} from '@lib/internalLinkProcessor/linkHandlers';
import {registerAnchorListeners} from '@lib/internalLinkProcessor/anchorListeners';

export class InternalLinkProcessor {
  constructor() {
    this.processingAddAiStyleSlugs = new Set();
    this.tagSearchVersion = 0;
    Object.assign(this, createLinkHandlers(this));
    this.processAddAiStyleLink = async(link) => {
      if(this.processingAddAiStyleSlugs.has(link.slug)) {
        return;
      }
      this.processingAddAiStyleSlugs.add(link.slug);
      try {
        const {module: {default: showViewTonePopup}, tone, tones} = await namedPromises({
          module: import('@components/popups/aiEditorPopup/viewTonePopup'),
          tone: this.managers.aiTonesManager.getToneBySlug(link.slug),
          tones: this.managers.aiTonesManager.getTones()
        });
        if(!tone) {
          throw new Error();
        }
        const savedTones = tones.filter((t) => t._ === 'aiComposeTone').length;
        const isSaved = !tone.pFlags.creator && tones.some((t) => t._ === 'aiComposeTone' && t.id.toString() === tone.id.toString());
        showViewTonePopup({
          tone,
          isSaved,
          savedTones
        });
      } catch(err) {
        toastNew({
          langPackKey: 'AiEditor.StyleNotFound'
        });
      } finally {
        this.processingAddAiStyleSlugs.delete(link.slug);
      }
    };
  }

  construct(managers) {
    this.managers = managers;
    registerAnchorListeners(this);
  }

  showUsernameResolveError(err) {
    if(err?.type === 'USERNAME_NOT_OCCUPIED') {
      toastNew({langPackKey: 'NoUsernameFound'});
    } else if(err?.type === 'USERNAME_INVALID') {
      toastNew({langPackKey: 'Alert.UserDoesntExists'});
    }
  }

  makeLink(type, uriParams) {
    return Object.assign({_: type}, uriParams);
  }

  processInternalLink(link) {
    const map = {
      [INTERNAL_LINK_TYPE.MESSAGE]: this.processMessageLink,
      [INTERNAL_LINK_TYPE.PRIVATE_POST]: this.processPrivatePostLink,
      [INTERNAL_LINK_TYPE.EMOJI_SET]: this.processStickerSetLink,
      [INTERNAL_LINK_TYPE.STICKER_SET]: this.processStickerSetLink,
      [INTERNAL_LINK_TYPE.JOIN_CHAT]: this.processJoinChatLink,
      [INTERNAL_LINK_TYPE.VOICE_CHAT]: this.processVoiceChatLink,
      [INTERNAL_LINK_TYPE.USER_PHONE_NUMBER]: this.processUserPhoneNumberLink,
      [INTERNAL_LINK_TYPE.INVOICE]: this.processInvoiceLink,
      [INTERNAL_LINK_TYPE.ATTACH_MENU_BOT]: this.processAttachMenuBotLink,
      [INTERNAL_LINK_TYPE.WEB_APP]: this.processWebAppLink,
      [INTERNAL_LINK_TYPE.ADD_LIST]: this.processListLink,
      [INTERNAL_LINK_TYPE.STORY]: this.processStoryLink,
      [INTERNAL_LINK_TYPE.BOOST]: this.processBoostLink,
      [INTERNAL_LINK_TYPE.PREMIUM_FEATURES]: this.processPremiumFeaturesLink,
      [INTERNAL_LINK_TYPE.GIFT_CODE]: this.processGiftCodeLink,
      [INTERNAL_LINK_TYPE.BUSINESS_CHAT]: this.processBusinessChatLink,
      [INTERNAL_LINK_TYPE.STARS_TOPUP]: this.processStarsTopupLink,
      [INTERNAL_LINK_TYPE.SHARE]: this.processShareLink,
      [INTERNAL_LINK_TYPE.UNIQUE_STAR_GIFT]: this.processUniqueStarGiftLink,
      [INTERNAL_LINK_TYPE.STAR_GIFT_COLLECTION]: this.processStarGiftCollectionLink,
      [INTERNAL_LINK_TYPE.STORY_ALBUM]: this.processStoryAlbumLink,
      [INTERNAL_LINK_TYPE.INSTANT_VIEW]: this.processInstantViewLink,
      [INTERNAL_LINK_TYPE.CONFERENCE_CALL]: this.processConferenceCallLink,
      [INTERNAL_LINK_TYPE.ADD_AI_STYLE]: this.processAddAiStyleLink
    };
    const processor = map[link._];
    if(!processor) {
      console.warn('Not supported internal link:', link);
      return;
    }
    return processor(link);
  }
}

const internalLinkProcessor = new InternalLinkProcessor();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.internalLinkProcessor = internalLinkProcessor);
export default internalLinkProcessor;
