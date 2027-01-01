import {defineDomainContract, command, query} from './declare';

export const storiesContract = defineDomainContract({
  domain: 'stories',
  methods: {
    getLatest: query({feature: 'stories'}),
    refreshReadStories: command({feature: 'stories'}),
    setAllArchived: command({feature: 'stories'}),
    setArchived: command({feature: 'stories'}),
    setLiked: command({feature: 'stories'}),
    getViewCounts: query({feature: 'stories'}),
    incrementStoryViews: command({feature: 'stories'}),
    exportStoryLink: query({feature: 'stories'}),
    activateStealthMode: command({feature: 'stories'}),
    deleteStories: command({feature: 'stories'}),
    editStory: command({feature: 'stories'}),
    getAlbums: query({feature: 'stories'}),
    getAlbumStories: query({feature: 'stories'}),
    getAllStories: query({feature: 'stories'}),
    getByIds: query({feature: 'stories'}),
    getChatsToSend: query({feature: 'stories'}),
    getPeersStoriesSegments: query({feature: 'stories'}),
    getPeerStories: query({feature: 'stories'}),
    getPeerStoriesSegments: query({feature: 'stories'}),
    getPinnedStories: query({feature: 'stories'}),
    getStealthMode: query({feature: 'stories'}),
    getStoriesArchive: query({feature: 'stories'}),
    getStoryReactionsList: query({feature: 'stories'}),
    getStoryViewsList: query({feature: 'stories'}),
    getUnreadType: query({feature: 'stories'}),
    hasArchive: query({feature: 'stories'}),
    readStories: command({feature: 'stories'}),
    reorderAlbums: command({feature: 'stories'}),
    reportStory: command({feature: 'stories'}),
    sendStory: command({feature: 'stories'}),
    togglePinnedStory: command({feature: 'stories'}),
    toggleStoryPinnedToTop: command({feature: 'stories'})
  }
});
