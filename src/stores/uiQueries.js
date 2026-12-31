import {defineSwrQuery} from '@stores/swr';
import rootScope from '@lib/rootScope';
import backend from '@backend';

function storyKey({id, peerId}) {
  return `${peerId}_${id}`;
}

function listen(names, handler) {
  names.forEach((name) => rootScope.addEventListener(name, handler));
  return () => names.forEach((name) => rootScope.removeEventListener(name, handler));
}

export const storyStore = defineSwrQuery({
  get: ({id, peerId}) => {
    const story = backend.stories.getStoryById(peerId, id);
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
  get: (id) => backend.stickers.getCustomEmojiDocument(id),
  key: (id) => '' + id,
  name: 'customEmoji'
});

export const availableEffectsStore = defineSwrQuery({
  get: () => backend.reactions.getAvailableEffects(),
  key: () => 'global',
  name: 'availableEffects'
});

export const availableReactionsByMessageStore = defineSwrQuery({
  get: (message) => backend.reactions.getAvailableReactionsByMessage(message),
  key: (message) => message ? `${message.peerId}_${message.mid}` : 'none',
  name: 'availableReactionsByMessage'
});

export const peerStoriesSegmentsStore = defineSwrQuery({
  get: (peerId) => backend.stories.getPeerStoriesSegments(peerId),
  key: (peerId) => peerId,
  name: 'peerStoriesSegments',
  subscribe: (invalidate) => listen(['peer_stories', 'stories_read', 'story_deleted', 'story_new'], (payload) => {
    invalidate(payload?.peerId ?? payload);
  })
});

export const channelRecommendationsStore = defineSwrQuery({
  get: (chatId) => backend.chats.getChannelRecommendations(chatId),
  key: (chatId) => chatId,
  name: 'channelRecommendations'
});

export const translatedTextStore = defineSwrQuery({
  get: (args) => backend.translations.translateText(args),
  key: (args) => args.peerId != null ? `${args.peerId}_${args.mid}_${args.lang}` : `${args.lang}_${args.text?.text || ''}`,
  name: 'translatedText'
});

export const summarizedTextStore = defineSwrQuery({
  get: (args) => backend.translations.summarizeText(args),
  key: ({lang, mid, peerId}) => `${peerId}_${mid}_${lang}`,
  name: 'summarizedText'
});

export const aiTonesStore = defineSwrQuery({
  get: () => backend.ai.getTones(),
  key: () => 'global',
  name: 'aiTones'
});

export const favedStickersStore = defineSwrQuery({
  get: () => backend.stickers.getFavedStickersStickers(),
  key: () => 'global',
  name: 'favedStickers'
});

export const savedGifsStore = defineSwrQuery({
  get: () => backend.stickers.getGifs(),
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
