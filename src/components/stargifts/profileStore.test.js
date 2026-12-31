import {afterEach, describe, expect, it, vi} from 'vitest';
import backend from '@backend';
import rootScope from '@lib/rootScope';
import '@helpers/peerIdPolyfill';
import {ALL_COLLECTIONS_ID, createProfileGiftsStore} from './profileStore';

describe('profile star-gift store', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads inventory, caches collection switches, and cleans up subscriptions', async() => {
    const oldMyId = rootScope.myId;
    const allGift = {raw: {_ : 'starGiftUnique', num: 1}, saved: {date: 2}};
    const collectionGift = {raw: {_ : 'starGiftUnique', num: 2}, saved: {date: 1}};
    const getProfileGifts = vi.spyOn(backend.payments, 'getProfileGifts').mockImplementation(async({collectionId}) => collectionId === 7
      ? {gifts: [collectionGift], collections: [{collection_id: 7, title: 'Saved'}], next: ''}
      : {gifts: [allGift], collections: [{collection_id: 7, title: 'Saved'}], next: ''});
    vi.spyOn(backend.chats, 'hasRights').mockResolvedValue(false);

    rootScope.myId = 10;

    try {
      const snapshots = [];
      const model = createProfileGiftsStore({peerId: 10});
      const unsubscribe = model.subscribe((snapshot) => snapshots.push(snapshot));
      await model.actions.loadNext();
      expect(model.store.chosenCollection).toBe(ALL_COLLECTIONS_ID);
      expect(model.store.items).toEqual([allGift]);
      expect(model.store.collections).toHaveLength(1);

      model.actions.setFilters({chosenCollection: 7});
      await vi.waitFor(() => expect(model.store.items).toEqual([collectionGift]));
      expect(getProfileGifts).toHaveBeenCalledTimes(2);

      model.actions.setFilters({chosenCollection: ALL_COLLECTIONS_ID});
      expect(model.store.items).toEqual([allGift]);
      expect(getProfileGifts).toHaveBeenCalledTimes(2);
      expect(snapshots.length).toBeGreaterThan(0);

      unsubscribe();
      model.destroy();
      expect(model.subscribe(() => undefined)()).toBe(true);
    } finally {
      rootScope.myId = oldMyId;
    }
  });

  it('keeps gift-link delivery in the neutral action model', async() => {
    const sendText = vi.spyOn(backend.messages, 'sendText').mockResolvedValue(undefined);

    const model = createProfileGiftsStore({peerId: 10});
    await model.actions.sendGiftLink({peerId: 20, threadId: 4, monoforumThreadId: 5}, 'gift-slug');
    expect(sendText).toHaveBeenCalledWith({
      peerId: 20,
      threadId: 4,
      replyToMonoforumPeerId: 5,
      text: 'https://t.me/nft/gift-slug'
    });
    model.destroy();
  });

  it('routes collection and emoji actions through domain managers', async() => {
    const oldMyId = rootScope.myId;
    const collection = {collection_id: 7, title: 'Saved'};
    vi.spyOn(backend.payments, 'getProfileGifts').mockResolvedValue({gifts: [], collections: [], next: ''});
    const createCollection = vi.spyOn(backend.payments, 'createCollection').mockResolvedValue(collection);
    const deleteCollection = vi.spyOn(backend.payments, 'deleteCollection').mockResolvedValue(true);
    vi.spyOn(backend.chats, 'hasRights').mockResolvedValue(false);
    const updateEmojiStatus = vi.spyOn(backend.chats, 'updateEmojiStatus').mockResolvedValue(undefined);
    vi.spyOn(backend.users, 'updateEmojiStatus').mockResolvedValue(undefined);
    rootScope.myId = 10;

    try {
      const model = createProfileGiftsStore({peerId: 10});
      await model.actions.createCollection('Saved');
      await model.actions.deleteCollection(7);
      const channelPeerId = 20..toPeerId(true);
      const emojiStatus = {_: 'inputEmojiStatusCollectible', collectible_id: 99};
      await model.actions.setEmojiStatus(channelPeerId, emojiStatus);
      expect(createCollection).toHaveBeenCalledWith({peerId: 10, title: 'Saved', stargift: []});
      expect(deleteCollection).toHaveBeenCalledWith({peerId: 10, collectionId: 7});
      expect(updateEmojiStatus).toHaveBeenCalledWith(channelPeerId.toChatId(), emojiStatus);
      model.destroy();
    } finally {
      rootScope.myId = oldMyId;
    }
  });
});
