import assumeType from '@helpers/assumeType';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import {getStickerSetInputById} from '@appManagers/utils/stickers/getStickerSetInput';

const DEFAULT_STICKER_PAGE_LIMIT = 100;
const DEFAULT_SEARCH_STICKER_LIMIT = 40;

function processFeaturedStickersResult(manager, res, unreadProp) {
  assumeType(res);
  if(res?._ === 'messages.featuredStickers') {
    manager.saveCoveredStickerSets(res.sets);
    if(unreadProp) {
      manager[unreadProp] = new Set(res.unread || []);
    }
  }
  return res;
}

export class StickersCatalogMixin {
  saveCoveredStickerSets(sets) {
    for(const covered of sets) {
      const {set, cover, documents} = covered;
      if(cover) {
        covered.cover = this.appDocsManager.saveDoc(cover, {type: 'stickerSetCover', setId: set.id});
      }
      const key = this.getCacheKey(getStickerSetInputById(set));
      if(documents) {
        this.saveStickerSet(covered, key);
      } else {
        const cached = this.storage.getFromCache(key);
        if(cached) {
          if(cached.set.hash !== set.hash) cached.refreshTime = 0;
          cached.set = set;
        }
      }
    }
    return sets;
  }

  async getFeaturedStickersPage({hash = 0, overwrite = false} = {}) {
    const result = await this.apiManager.invokeApiHashable({
      method: 'messages.getFeaturedStickers',
      params: {hash},
      overwrite,
      processResult: (res) => processFeaturedStickersResult(this, res, 'featuredStickersUnread')
    });
    this.featuredStickersPage = result || this.featuredStickersPage;
    return this.featuredStickersPage;
  }

  async getFeaturedStickers(options) {
    const result = await this.getFeaturedStickersPage(options);
    return result?.sets || [];
  }

  async getFeaturedEmojiStickersPage({hash = 0, overwrite = false} = {}) {
    if(!overwrite) {
      if(this.featuredEmojiStickersPage) {
        return this.featuredEmojiStickersPage;
      }
      if(this.featuredEmojiStickersRequest) {
        return this.featuredEmojiStickersRequest;
      }
    }
    const request = this.apiManager.invokeApiHashable({
      method: 'messages.getFeaturedEmojiStickers',
      params: {hash},
      overwrite,
      processResult: (res) => processFeaturedStickersResult(this, res, 'featuredEmojiStickersUnread')
    });
    this.featuredEmojiStickersRequest = request;
    return request.then((result) => {
      this.featuredEmojiStickersPage = result || this.featuredEmojiStickersPage;
      return this.featuredEmojiStickersPage;
    }).finally(() => {
      if(this.featuredEmojiStickersRequest === request) {
        this.featuredEmojiStickersRequest = undefined;
      }
    });
  }

  async getFeaturedEmojiStickers(options) {
    const result = await this.getFeaturedEmojiStickersPage(options);
    return result?.sets || [];
  }

  readFeaturedStickers(ids) {
    const featuredIds = Array.isArray(ids) ? ids : [ids];
    return this.apiManager.invokeApi('messages.readFeaturedStickers', {
      id: featuredIds
    }).then((result) => {
      for(const page of [this.featuredStickersPage, this.featuredEmojiStickersPage]) {
        if(page) page.unread = page.unread.filter((id) => !featuredIds.includes(id));
      }
      for(const id of featuredIds) {
        this.featuredStickersUnread.delete(id);
        this.featuredEmojiStickersUnread.delete(id);
      }
      this.rootScope.dispatchEvent('featured_stickers_read', featuredIds);
      return result;
    });
  }

  async getOldFeaturedStickersPage({offset = 0, limit = DEFAULT_STICKER_PAGE_LIMIT, hash = 0, overwrite = false} = {}) {
    const result = await this.apiManager.invokeApiHashable({
      method: 'messages.getOldFeaturedStickers',
      params: {
        offset,
        limit,
        hash
      },
      overwrite,
      processResult: (res) => processFeaturedStickersResult(this, res)
    });
    return result;
  }

  async getOldFeaturedStickers(options) {
    const result = await this.getOldFeaturedStickersPage(options);
    return result?.sets || [];
  }

  getInputStickeredMedia(media) {
    if(!media) {
      return;
    }
    if(media._ === 'inputStickeredMediaPhoto' || media._ === 'inputStickeredMediaDocument') {
      return media;
    }
    if(media._ === 'inputPhoto') {
      return {_: 'inputStickeredMediaPhoto', id: media};
    }
    if(media._ === 'inputDocument') {
      return {_: 'inputStickeredMediaDocument', id: media};
    }
    const photo = media._ === 'photo' ? media : media._ === 'messageMediaPhoto' ? media.photo : media.photo?._ === 'photo' ? media.photo : undefined;
    if(photo) {
      return {_: 'inputStickeredMediaPhoto', id: getPhotoInput(photo)};
    }
    const document = media._ === 'document' ? media : media._ === 'messageMediaDocument' ? media.document : media.document?._ === 'document' ? media.document : undefined;
    if(document) {
      return {_: 'inputStickeredMediaDocument', id: getDocumentInput(document)};
    }
    if(media._ === 'inputMediaPhoto') {
      return {_: 'inputStickeredMediaPhoto', id: media.id};
    }
    if(media._ === 'inputMediaDocument') {
      return {_: 'inputStickeredMediaDocument', id: media.id};
    }
  }

  async getAttachedStickers(media, {overwrite = false} = {}) {
    const input = this.getInputStickeredMedia(media);
    if(!input) {
      return [];
    }
    const cacheKey = this.getCacheKey(input);
    if(!overwrite && this.attachedStickersPages[cacheKey]) {
      return this.attachedStickersPages[cacheKey];
    }
    const request = this.apiManager.invokeApi('messages.getAttachedStickers', {
      media: input
    }).then((sets) => {
      this.saveCoveredStickerSets(sets);
      return sets;
    }).catch((error) => {
      delete this.attachedStickersPages[cacheKey];
      throw error;
    });
    this.attachedStickersPages[cacheKey] = request;
    return request;
  }

  async getArchivedStickers({masks = false, emojis = false, offsetId = 0, limit = DEFAULT_STICKER_PAGE_LIMIT, overwrite = false} = {}) {
    const flags = (masks ? 1 : 0) | (emojis ? 2 : 0);
    const cacheKey = `${flags}:${offsetId}:${limit}`;
    if(!overwrite && this.archivedStickersPages[cacheKey]) {
      return this.archivedStickersPages[cacheKey];
    }
    const request = this.apiManager.invokeApi('messages.getArchivedStickers', {
      flags,
      masks: masks || undefined,
      emojis: emojis || undefined,
      offset_id: offsetId,
      limit
    }).then((result) => {
      this.saveCoveredStickerSets(result.sets);
      const last = result.sets?.at(-1)?.set;
      const nextOffsetId = result.sets?.length && result.sets.length < result.count ? last?.id : undefined;
      return Object.assign({}, result, {
        offset_id: offsetId,
        next_offset_id: nextOffsetId,
        has_more: nextOffsetId !== undefined
      });
    }).catch((error) => {
      delete this.archivedStickersPages[cacheKey];
      throw error;
    });
    this.archivedStickersPages[cacheKey] = request;
    return request;
  }

  async getArchivedStickerSets(options) {
    const result = await this.getArchivedStickers(options);
    return result.sets;
  }

  async collectStickerSets(loadPage, offsetId = 0) {
    const sets = [];
    while(true) {
      const page = await loadPage(offsetId);
      sets.push(...page.sets);
      const next = page.sets.at(-1)?.set.id;
      if(sets.length >= page.count || next === undefined || String(next) === String(offsetId)) {
        return {count: page.count, sets};
      }
      offsetId = next;
    }
  }

  getAllArchivedStickers(options = {}) {
    return this.collectStickerSets((offsetId) => this.getArchivedStickers({...options, offsetId}), options.offsetId);
  }

  async getMaskStickers({hash = 0, overwrite = false} = {}) {
    const result = await this.apiManager.invokeApiHashable({
      method: 'messages.getMaskStickers',
      params: {hash},
      overwrite,
      processResult: this.processAllStickersResult
    });
    this.maskStickers = result || this.maskStickers;
    return this.maskStickers;
  }

  async searchEmojiStickerSetsPage({query = '', excludeFeatured = false, hash = 0, overwrite = false} = {}) {
    const result = await this.apiManager.invokeApiHashable({
      method: 'messages.searchEmojiStickerSets',
      params: {
        flags: excludeFeatured ? 1 : 0,
        exclude_featured: excludeFeatured || undefined,
        q: query,
        hash
      },
      overwrite,
      processResult: (res) => {
        assumeType(res);
        this.saveCoveredStickerSets(res.sets);
        return res;
      }
    });
    const key = `${excludeFeatured ? 1 : 0}:${query}`;
    this.emojiStickerSetSearchPages[key] = result;
    return result;
  }

  async searchEmojiStickerSets(query, options) {
    const result = await this.searchEmojiStickerSetsPage(Object.assign({}, options, {query}));
    return result?.sets || [];
  }

  getSearchLanguageCodes() {
    if(typeof navigator === 'undefined') {
      return [];
    }
    return [...new Set((navigator.languages || [navigator.language]).filter(Boolean))];
  }

  async searchStickersPage({query = '', emojis = false, emoticon = '', langCodes = this.getSearchLanguageCodes(), offset = 0, limit = DEFAULT_SEARCH_STICKER_LIMIT, hash = 0, overwrite = false} = {}) {
    const result = await this.apiManager.invokeApiHashable({
      method: 'messages.searchStickers',
      params: {
        flags: emojis ? 1 : 0,
        emojis: emojis || undefined,
        q: query,
        emoticon,
        lang_code: langCodes,
        offset,
        limit,
        hash
      },
      overwrite,
      processResult: (res) => {
        assumeType(res);
        if(res?.stickers) {
          this.saveStickers(res.stickers, {type: 'stickerSearch', query});
        }
        return res;
      }
    });
    const key = `${emojis ? 1 : 0}:${query}:${emoticon}:${offset}:${limit}`;
    this.stickerSearchPages[key] = result;
    return result;
  }
}
