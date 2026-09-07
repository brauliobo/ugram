import {defineSwrQuery} from '@stores/swr';
import rootScope from '@lib/rootScope';

function storyKey({id, peerId}) {
  return `${peerId}_${id}`;
}

function listen(names, handler) {
  names.forEach((name) => rootScope.addEventListener(name, handler));
  return () => names.forEach((name) => rootScope.removeEventListener(name, handler));
}

export const storyStore = defineSwrQuery({
  get: ({id, peerId}) => {
    const story = rootScope.managers.appStoriesManager.getStoryById(peerId, id);
    if(story && typeof story.then === 'function') return story.then((value) => value ?? null);
    return story ?? null;
  },
  key: storyKey,
  name: 'story',
  subscribe: (invalidate) => listen(['peer_stories', 'story_deleted', 'story_new', 'story_update'], (payload) => {
    const peerId = payload?.peerId ?? payload;
    const id = payload?.id ?? payload?.story?.id;
    if(peerId != null && id != null) invalidate({id, peerId});
  })
});

export const customEmojiStore = defineSwrQuery({
  get: (id) => rootScope.managers.appEmojiManager.getCustomEmojiDocument(id),
  key: (id) => '' + id,
  name: 'customEmoji'
});

export const availableEffectsStore = defineSwrQuery({
  get: () => rootScope.managers.appReactionsManager.getAvailableEffects(),
  key: () => 'global',
  name: 'availableEffects'
});

export const availableReactionsByMessageStore = defineSwrQuery({
  get: (message) => rootScope.managers.appReactionsManager.getAvailableReactionsByMessage(message),
  key: (message) => message ? `${message.peerId}_${message.mid}` : 'none',
  name: 'availableReactionsByMessage'
});

export const peerStoriesSegmentsStore = defineSwrQuery({
  get: (peerId) => rootScope.managers.appStoriesManager.getPeerStoriesSegments(peerId),
  key: (peerId) => peerId,
  name: 'peerStoriesSegments',
  subscribe: (invalidate) => listen(['peer_stories', 'stories_read', 'story_deleted', 'story_new'], (payload) => {
    invalidate(payload?.peerId ?? payload);
  })
});

export const channelRecommendationsStore = defineSwrQuery({
  get: (chatId) => rootScope.managers.appChatsManager.getChannelRecommendations(chatId),
  key: (chatId) => chatId,
  name: 'channelRecommendations'
});

export const translatedTextStore = defineSwrQuery({
  get: (args) => rootScope.managers.appTranslationsManager.translateText(args),
  key: (args) => args.peerId != null ? `${args.peerId}_${args.mid}_${args.lang}` : `${args.lang}_${args.text?.text || ''}`,
  name: 'translatedText'
});

export const summarizedTextStore = defineSwrQuery({
  get: (args) => rootScope.managers.appTranslationsManager.summarizeText(args),
  key: ({lang, mid, peerId}) => `${peerId}_${mid}_${lang}`,
  name: 'summarizedText'
});

export const aiTonesStore = defineSwrQuery({
  get: () => rootScope.managers.aiTonesManager.getTones(),
  key: () => 'global',
  name: 'aiTones'
});

export const favedStickersStore = defineSwrQuery({
  get: () => rootScope.managers.appStickersManager.getFavedStickersStickers(),
  key: () => 'global',
  name: 'favedStickers'
});

export const savedGifsStore = defineSwrQuery({
  get: () => rootScope.managers.appGifsManager.getGifs(),
  key: () => 'global',
  name: 'savedGifs'
});

export const getCachedStory = (peerId, id) => storyStore.getCached({id, peerId});
export const requestStory = (peerId, id) => storyStore.request({id, peerId});
export const getCachedCustomEmoji = (id) => customEmojiStore.getCached(id);
export const requestCustomEmoji = (id) => customEmojiStore.request(id);
export const getCachedAvailableEffects = () => availableEffectsStore.getCached();
export const getCachedAvailableEffect = (docId) => getCachedAvailableEffects()?.find((effect) => '' + effect.id === '' + docId);
export const getCachedPeerStoriesSegments = (peerId) => peerStoriesSegmentsStore.getCached(peerId);
export const getCachedChannelRecommendations = (chatId) => channelRecommendationsStore.getCached(chatId);
export const getCachedAiTones = () => aiTonesStore.getCached();
export const getCachedFavedStickers = () => favedStickersStore.getCached();
export const getCachedSavedGifs = () => savedGifsStore.getCached();
