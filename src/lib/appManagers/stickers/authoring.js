import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import {getStickerSetInputById, getStickerSetInputByStickerSet} from '@appManagers/utils/stickers/getStickerSetInput';

function toInputDocument(document) {
  return document?._ === 'inputDocument' ? document : getDocumentInput(document);
}

function toInputStickerSet(stickerSet) {
  return stickerSet?._?.startsWith?.('inputStickerSet') ? stickerSet : getStickerSetInputByStickerSet(stickerSet);
}

function buildInputStickerSetItem({document, emoji, maskCoords, keywords}) {
  return {
    flags: (maskCoords ? 1 : 0) | (keywords ? 2 : 0),
    document: toInputDocument(document),
    emoji,
    mask_coords: maskCoords,
    keywords
  };
}

function runAuthoringMutation(manager, method, params) {
  return manager.enqueueStickerMutation(() => manager.apiManager.invokeApi(method, params)
    .then((result) => manager.saveAuthoringStickerSet(result)));
}

export class StickersAuthoringMixin {
  async getMyStickerSetsPage({offsetId = 0, limit = 100} = {}) {
    const result = await this.apiManager.invokeApi('messages.getMyStickers', {
      offset_id: offsetId,
      limit
    });
    const sets = result.sets || [];
    sets.forEach((covered) => {
      if(covered.cover) {
        covered.cover = this.appDocsManager.saveDoc(covered.cover, {type: 'myStickerSetCover'});
      }
      const cacheKey = this.getCacheKey(getStickerSetInputById(covered.set));
      const cachedSet = this.storage.getFromCache(cacheKey) || {
        _: 'messages.stickerSet',
        documents: [],
        keywords: [],
        packs: [],
        set: covered.set
      };
      Object.assign(cachedSet, {
        cover: covered.cover,
        refreshTime: Date.now(),
        set: covered.set
      });
      this.storage.setToCache(cacheKey, cachedSet);
    });
    return {
      count: result.count || 0,
      sets
    };
  }

  async getMyStickerSets({limit = 100, offsetId = 0, overwrite = false} = {}) {
    if(this.myStickerSets && !overwrite) {
      return this.myStickerSets;
    }
    if(this.myStickerSetsPromise && !overwrite) {
      return this.myStickerSetsPromise;
    }
    const promise = (async() => {
      const allSets = [];
      let count = 0;
      let nextOffsetId = offsetId;
      do {
        const page = await this.getMyStickerSetsPage({offsetId: nextOffsetId, limit});
        count = page.count;
        allSets.push(...page.sets);
        const lastSet = page.sets.at(-1)?.set;
        const next = lastSet?.id;
        if(!page.sets.length || allSets.length >= count || next === undefined || String(next) === String(nextOffsetId)) {
          break;
        }
        nextOffsetId = next;
      } while(true);
      const result = {count, sets: allSets};
      this.myStickerSets = result;
      return result;
    })();
    this.myStickerSetsPromise = promise;
    try {
      return await promise;
    } finally {
      if(this.myStickerSetsPromise === promise) {
        this.myStickerSetsPromise = undefined;
      }
    }
  }

  enqueueStickerMutation(operation) {
    const next = this.stickerMutationQueue.catch(() => undefined).then(operation);
    this.stickerMutationQueue = next.catch(() => undefined);
    return next;
  }

  saveAuthoringStickerSet(stickerSet) {
    if(stickerSet?._ !== 'messages.stickerSet' || !stickerSet.set) {
      return stickerSet;
    }
    this.saveStickerSet(stickerSet, this.getCacheKey(getStickerSetInputByStickerSet(stickerSet.set)));
    this.myStickerSets = undefined;
    this.rootScope.dispatchEvent('sticker_set_updated', stickerSet);
    return stickerSet;
  }

  checkShortName(shortName) {
    return this.apiManager.invokeApi('stickers.checkShortName', {short_name: shortName}).then(() => 'available').catch((error) => {
      if(error?.type === 'SHORT_NAME_OCCUPIED') {
        return 'taken';
      }
      return 'invalid';
    });
  }

  suggestShortName(title) {
    return this.apiManager.invokeApi('stickers.suggestShortName', {title}).then((result) => result.short_name);
  }

  createStickerSet({title, shortName, userId, stickers = [], masks = false, emojis = false, textColor = false, thumb, software} = {}) {
    const flags = (masks ? 1 : 0) | (thumb ? 4 : 0) | (software ? 8 : 0) | (emojis ? 32 : 0) | (textColor ? 64 : 0);
    const inputUserId = userId?.toUserId?.() || userId || this.rootScope.myId.toUserId();
    return runAuthoringMutation(this, 'stickers.createStickerSet', {
      flags,
      user_id: this.appUsersManager.getUserInput(inputUserId),
      title,
      short_name: shortName,
      thumb: thumb ? getDocumentInput(thumb) : undefined,
      stickers,
      software
    });
  }

  addStickerToSet({stickerSet, document, emoji, maskCoords, keywords} = {}) {
    return runAuthoringMutation(this, 'stickers.addStickerToSet', {
      stickerset: toInputStickerSet(stickerSet),
      sticker: buildInputStickerSetItem({document, emoji, maskCoords, keywords})
    });
  }

  changeStickerPosition({document, position} = {}) {
    return runAuthoringMutation(this, 'stickers.changeStickerPosition', {
      sticker: toInputDocument(document),
      position
    });
  }

  removeStickerFromSet({document} = {}) {
    return runAuthoringMutation(this, 'stickers.removeStickerFromSet', {
      sticker: toInputDocument(document)
    });
  }

  replaceSticker({document, newDocument, emoji, maskCoords, keywords} = {}) {
    return runAuthoringMutation(this, 'stickers.replaceSticker', {
      sticker: toInputDocument(document),
      new_sticker: buildInputStickerSetItem({document: newDocument, emoji, maskCoords, keywords})
    });
  }

  changeSticker({document, emoji, maskCoords, keywords} = {}) {
    const flags = (emoji !== undefined ? 1 : 0) | (maskCoords !== undefined ? 2 : 0) | (keywords !== undefined ? 4 : 0);
    return runAuthoringMutation(this, 'stickers.changeSticker', {
      flags,
      sticker: toInputDocument(document),
      emoji,
      mask_coords: maskCoords,
      keywords
    });
  }

  renameStickerSet({stickerSet, title} = {}) {
    return runAuthoringMutation(this, 'stickers.renameStickerSet', {
      stickerset: toInputStickerSet(stickerSet),
      title
    });
  }

  setStickerSetThumb({stickerSet, thumb, thumbDocumentId} = {}) {
    const flags = (thumb ? 1 : 0) | (thumbDocumentId ? 2 : 0);
    return runAuthoringMutation(this, 'stickers.setStickerSetThumb', {
      flags,
      stickerset: toInputStickerSet(stickerSet),
      thumb: thumb ? getDocumentInput(thumb) : undefined,
      thumb_document_id: thumbDocumentId
    });
  }

  deleteStickerSet(stickerSet) {
    const input = toInputStickerSet(stickerSet);
    return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.deleteStickerSet', {
      stickerset: input
    }).then((result) => {
      if(result) {
        const cacheKey = this.getCacheKey(input);
        this.storage.delete(cacheKey, true);
        this.myStickerSets = undefined;
        this.rootScope.dispatchEvent('stickers_deleted', stickerSet?.set || stickerSet);
      }
      return result;
    }));
  }
}
