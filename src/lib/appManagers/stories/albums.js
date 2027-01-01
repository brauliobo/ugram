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

  publishAlbums(peerId) {
    const cache = this.getPeerStoriesCache(peerId);
    cache.albumsHash = undefined;
    this.rootScope.dispatchEvent('story_albums_changed', {peerId, albums: this.getCachedAlbumsList(peerId)});
  }

  setAlbumMembership(cache, albumId, ids, included) {
    for(const id of ids) {
      const story = cache.storiesMap.get(id);
      if(story?._ !== 'storyItem') continue;
      const albums = new Set(story.albums);
      if(included) albums.add(albumId);
      else albums.delete(albumId);
      story.albums = [...albums];
      this.rootScope.dispatchEvent('story_update', {peerId: cache.peerId, story});
    }
  }

  async createAlbum(peerId, title, storyIds = []) {
    const info = await this.apiManager.invokeApi('stories.createAlbum', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      title,
      stories: storyIds
    });
    const cache = this.getPeerStoriesCache(peerId);
    const id = info.album_id;
    cache.albums.set(id, {info, ids: storyIds.slice(), count: storyIds.length, loadedAll: true});
    cache.albumsOrder ??= [];
    cache.albumsOrder.push(id);
    this.setAlbumMembership(cache, id, storyIds, true);
    this.publishAlbums(peerId);
    return info;
  }

  async updateAlbum(peerId, albumId, {title, addStories, deleteStories}) {
    const info = await this.apiManager.invokeApi('stories.updateAlbum', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      album_id: albumId,
      title,
      add_stories: addStories,
      delete_stories: deleteStories
    });
    const cache = this.getPeerStoriesCache(peerId);
    const album = cache.albums.get(albumId);
    album.info = info;
    if(addStories || deleteStories) {
      this.setAlbumMembership(cache, albumId, addStories ?? [], true);
      this.setAlbumMembership(cache, albumId, deleteStories ?? [], false);
      album.ids = [];
      album.count = 0;
      album.loadedAll = false;
    }
    this.publishAlbums(peerId);
    return info;
  }

  async deleteAlbum(peerId, albumId) {
    await this.apiManager.invokeApi('stories.deleteAlbum', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      album_id: albumId
    });
    const cache = this.getPeerStoriesCache(peerId);
    cache.albums.delete(albumId);
    cache.albumsOrder = cache.albumsOrder.filter(id => id !== albumId);
    const affected = [...cache.storiesMap.values()].filter(item => item.albums?.includes(albumId));
    this.setAlbumMembership(cache, albumId, affected.map(item => item.id), false);
    this.publishAlbums(peerId);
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
