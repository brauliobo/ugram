export class StoriesAlbumsMixin {
  getStoryAlbums(storyItem) {
    var _a;
    return (storyItem === null || storyItem === void 0 ? void 0 : storyItem._) === 'storyItem' ? (_a = storyItem.albums) !== null && _a !== void 0 ? _a : [] : [];
  }

  syncAlbumsCacheForStory(cache, storyItem, oldAlbums = [], allowInsert = true) {
    const newAlbums = new Set(this.getStoryAlbums(storyItem));
    const oldAlbumsSet = new Set(oldAlbums);
    for(const [albumId, album] of cache.albums) {
      const index = album.ids.indexOf(storyItem.id);
      const wasPresent = index !== -1 || oldAlbumsSet.has(albumId);
      const shouldBePresent = newAlbums.has(albumId);
      if(!shouldBePresent) {
        if(index !== -1) {
          album.ids.splice(index, 1);
        }
        if(wasPresent) {
          album.count = Math.max(0, album.count - 1);
        }
        continue;
      }
      if(wasPresent) {
        continue;
      }
      if(allowInsert && index === -1) {
        album.ids.push(storyItem.id);
      }
      album.count += 1;
    }
  }

  removeStoryFromAlbumsCache(cache, storyItem) {
    if(!storyItem) {
      return;
    }
    const albums = new Set(this.getStoryAlbums(storyItem));
    for(const [albumId, album] of cache.albums) {
      const index = album.ids.indexOf(storyItem.id);
      const wasPresent = index !== -1 || albums.has(albumId);
      if(index !== -1) {
        album.ids.splice(index, 1);
      }
      if(wasPresent) {
        album.count = Math.max(0, album.count - 1);
      }
    }
  }

  getAlbumStoriesCacheSnapshot(peerId, albumId) {
    var _a;
    const cache = this.getPeerStoriesCache(peerId);
    const album = cache.albums.get(albumId);
    const stories = album ?
      album.ids.map((storyId) => cache.storiesMap.get(storyId)).filter(Boolean) :
      [];
    return {
      stories,
      count: (_a = album === null || album === void 0 ? void 0 : album.count) !== null && _a !== void 0 ? _a : stories.length,
      loaded: !!(album === null || album === void 0 ? void 0 : album.loadedAll)
    };
  }

  getCachedAlbumsList(peerId) {
    var _a, _b;
    const cache = this.getPeerStoriesCache(peerId);
    return (_b = (_a = cache.albumsOrder) === null || _a === void 0 ? void 0 : _a.map((albumId) => cache.albums.get(albumId).info)) !== null && _b !== void 0 ? _b : [];
  }

  getAlbums(peerId, revalidate = false) {
    const cache = this.getPeerStoriesCache(peerId);
    if(!revalidate && cache.albumsOrder) {
      return cache.albumsOrder.map((albumId) => cache.albums.get(albumId).info);
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getAlbums',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        hash: cache.albumsHash
      },
      processResult: (response) => {
        if(response._ === 'stories.albumsNotModified') {
          return cache.albumsOrder.map((albumId) => cache.albums.get(albumId).info);
        }
        cache.albumsOrder = [];
        for(const album of response.albums) {
          if(album.icon_photo)
            this.appPhotosManager.savePhoto(album.icon_photo);
          if(album.icon_video)
            this.appDocsManager.saveDoc(album.icon_video);
          cache.albumsOrder.push(album.album_id);
          cache.albums.set(album.album_id, {
            info: album,
            ids: [],
            count: 0,
            loadedAll: false
          });
        }
        cache.albumsHash = response.hash;
        return response.albums;
      }
    });
  }

  getAlbumStories(peerId, albumId, limit, offsetId = 0) {
    var _a;
    const cache = this.getPeerStoriesCache(peerId);
    let cachedAlbum = cache.albums.get(albumId);
    if(!cachedAlbum) {
      const result = this.getAlbums(peerId);
      const after = () => {
        cachedAlbum = cache.albums.get(albumId);
        if(!cachedAlbum)
          return {count: 0, stories: []};
        return this.getAlbumStories(peerId, albumId, limit, offsetId);
      };
      return result instanceof Promise ? result.then(after) : after();
    }
    let slice;
    const index = offsetId ? cachedAlbum.ids.findIndex((storyId) => storyId < offsetId) : 0;
    if(index !== -1) {
      const sliced = cachedAlbum.ids.slice(index, index + limit);
      if(sliced.length === limit || cachedAlbum.loadedAll) {
        slice = sliced.map((storyId) => cache.storiesMap.get(storyId));
      }
    }
    if(slice) {
      return {count: cachedAlbum.count, stories: slice};
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getAlbumStories',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        album_id: albumId,
        limit,
        offset: (_a = cachedAlbum === null || cachedAlbum === void 0 ? void 0 : cachedAlbum.ids.length) !== null && _a !== void 0 ? _a : 0
      },
      processResult: (response) => {
        this.saveStoriesStories(response, cache);
        for(const story of response.stories) {
          if(story._ !== 'storyItemDeleted' && !cachedAlbum.ids.includes(story.id)) {
            cachedAlbum.ids.push(story.id);
          }
        }
        cachedAlbum.count = response.count;
        cachedAlbum.loadedAll = cachedAlbum.ids.length === response.count;
        return this.getAlbumStories(peerId, albumId, limit, offsetId);
      }
    });
  }

  async createAlbum(peerId, title, storyIds) {
    var _a, _b;
    const album = await this.apiManager.invokeApi('stories.createAlbum', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      title,
      stories: storyIds !== null && storyIds !== void 0 ? storyIds : []
    });
    const cache = this.getPeerStoriesCache(peerId);
    cache.albums.set(album.album_id, {
      info: album,
      ids: (_a = storyIds === null || storyIds === void 0 ? void 0 : storyIds.slice()) !== null && _a !== void 0 ? _a : [],
      count: (_b = storyIds === null || storyIds === void 0 ? void 0 : storyIds.length) !== null && _b !== void 0 ? _b : 0,
      loadedAll: true
    });
    if(!cache.albumsOrder)
      cache.albumsOrder = [];
    cache.albumsOrder.push(album.album_id);
    cache.albumsHash = undefined;
    this.rootScope.dispatchEvent('story_album_created', {
      peerId,
      albumId: album.album_id,
      albums: this.getCachedAlbumsList(peerId)
    });
    return album;
  }

  async updateAlbum(peerId, albumId, opts) {
    var _a, _b, _c, _d, _e, _f;
    const cache = this.getPeerStoriesCache(peerId);
    const cachedAlbum = cache.albums.get(albumId);
    // snapshot
    const oldCachedIds = cachedAlbum === null || cachedAlbum === void 0 ? void 0 : cachedAlbum.ids.slice();
    const oldCachedCount = cachedAlbum === null || cachedAlbum === void 0 ? void 0 : cachedAlbum.count;
    const oldStoryAlbums = new Map();
    // optimistically update cache and dispatch
    if(opts.addStories) {
      for(const id of opts.addStories) {
        const s = this.getStoryByIdCached(peerId, id);
        if((s === null || s === void 0 ? void 0 : s._) === 'storyItem') {
          oldStoryAlbums.set(id, (_a = s.albums) === null || _a === void 0 ? void 0 : _a.slice());
          (_b = s.albums) !== null && _b !== void 0 ? _b : (s.albums = []);
          if(!s.albums.includes(albumId))
            s.albums.push(albumId);
        }
      }
    }
    if(opts.deleteStories) {
      for(const id of opts.deleteStories) {
        const s = this.getStoryByIdCached(peerId, id);
        if((s === null || s === void 0 ? void 0 : s._) === 'storyItem') {
          oldStoryAlbums.set(id, (_c = s.albums) === null || _c === void 0 ? void 0 : _c.slice());
          if(s.albums)
            s.albums = s.albums.filter((a) => a !== albumId);
        }
      }
    }
    if(cachedAlbum) {
      if(opts.addStories) {
        let addedCount = 0;
        for(const id of opts.addStories) {
          const hadId = cachedAlbum.ids.includes(id);
          const hadAlbum = hadId || ((_d = oldStoryAlbums.get(id)) === null || _d === void 0 ? void 0 : _d.includes(albumId));
          if(!hadId)
            cachedAlbum.ids.push(id);
          if(!hadAlbum)
            ++addedCount;
        }
        cachedAlbum.count += addedCount;
      }
      if(opts.deleteStories) {
        let deletedCount = 0;
        const deleteSet = new Set(opts.deleteStories);
        for(const id of deleteSet) {
          if(cachedAlbum.ids.includes(id) || ((_e = oldStoryAlbums.get(id)) === null || _e === void 0 ? void 0 : _e.includes(albumId))) {
            ++deletedCount;
          }
        }
        cachedAlbum.ids = cachedAlbum.ids.filter((id) => !opts.deleteStories.includes(id));
        cachedAlbum.count = Math.max(0, cachedAlbum.count - deletedCount);
      }
      if(opts.title) {
        cachedAlbum.info.title = opts.title;
      }
    }
    cache.albumsHash = undefined;
    const addedItems = (_f = opts.addStories) === null || _f === void 0 ? void 0 : _f.map((id) => this.getStoryByIdCached(peerId, id)).filter((s) => !!s && s._ === 'storyItem');
    this.rootScope.dispatchEvent('story_album_updated', {
      peerId,
      albumId,
      addStories: (addedItems === null || addedItems === void 0 ? void 0 : addedItems.length) ? addedItems : undefined,
      deleteStories: opts.deleteStories,
      albums: this.getCachedAlbumsList(peerId)
    });
    try {
      const album = await this.apiManager.invokeApi('stories.updateAlbum', {
        peer: this.appPeersManager.getInputPeerById(peerId),
        album_id: albumId,
        title: opts.title,
        add_stories: opts.addStories,
        delete_stories: opts.deleteStories
      });
      if(cachedAlbum)
        cachedAlbum.info = album;
      return album;
    } catch(err) {
      // revert caches and dispatch
      for(const [id, oldAlbums] of oldStoryAlbums) {
        const s = this.getStoryByIdCached(peerId, id);
        if((s === null || s === void 0 ? void 0 : s._) === 'storyItem')
          s.albums = oldAlbums;
      }
      if(cachedAlbum) {
        cachedAlbum.ids = oldCachedIds;
        cachedAlbum.count = oldCachedCount;
      }
      cache.albumsHash = undefined;
      this.rootScope.dispatchEvent('story_album_updated', {
        peerId,
        albumId,
        albums: this.getCachedAlbumsList(peerId)
      });
      throw err;
    }
  }

  async deleteAlbum(peerId, albumId) {
    await this.apiManager.invokeApi('stories.deleteAlbum', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      album_id: albumId
    });
    const cache = this.getPeerStoriesCache(peerId);
    cache.albums.delete(albumId);
    if(cache.albumsOrder) {
      cache.albumsOrder = cache.albumsOrder.filter((id) => id !== albumId);
    }
    cache.albumsHash = undefined;
    this.rootScope.dispatchEvent('story_album_deleted', {peerId, albumId, albums: this.getCachedAlbumsList(peerId)});
  }

  reorderAlbums(peerId, order) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.reorderAlbums',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        order
      },
      processResult: (result) => {
        const cache = this.getPeerStoriesCache(peerId);
        cache.albumsOrder = order.slice();
        cache.albumsHash = undefined;
        this.rootScope.dispatchEvent('story_albums_reordered', {
          peerId,
          order: cache.albumsOrder.slice()
        });
        return result;
      }
    });
  }
}
