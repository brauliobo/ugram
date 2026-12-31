import {defineDomainContract, command, query} from './declare';

export const storiesContract = defineDomainContract({
  domain: 'stories',
  methods: {
    activateStealthMode: command({feature: 'stories'}),
    cantPinDeleteStories: query({feature: 'stories'}),
    deleteStories: command({feature: 'stories'}),
    editStory: command({feature: 'stories'}),
    getAlbums: query({feature: 'stories'}),
    getAlbumStories: query({feature: 'stories'}),
    getAllStories: query({feature: 'stories'}),
    getChatsToSend: query({feature: 'stories'}),
    getPeersStoriesSegments: query({feature: 'stories'}),
    getPeerStories: query({feature: 'stories'}),
    getPeerStoriesSegments: query({feature: 'stories'}),
    getPinnedStories: query({feature: 'stories'}),
    getStealthMode: query({feature: 'stories'}),
    getStoriesArchive: query({feature: 'stories'}),
    getStoriesById: query({feature: 'stories'}),
    getStoryById: query({feature: 'stories'}),
    getStoryReactionsList: query({feature: 'stories'}),
    getStoryViewsList: query({feature: 'stories'}),
    getUnreadType: query({feature: 'stories'}),
    hasArchive: query({feature: 'stories'}),
    hasRights: query({feature: 'stories'}),
    readStories: command({feature: 'stories'}),
    reorderAlbums: command({feature: 'stories'}),
    reportStory: command({feature: 'stories'}),
    sendStory: command({feature: 'stories'}),
    togglePinnedStory: command({feature: 'stories'}),
    toggleStoryPinnedToTop: command({feature: 'stories'})
  }
});
