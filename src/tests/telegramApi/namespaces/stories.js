export default {
  'stories.getAllStories'() {
    return {
      _: 'stories.allStories',
      pFlags: {},
      count: 0,
      state: '',
      peer_stories: [],
      chats: [],
      users: [],
      stealth_mode: {_: 'storiesStealthMode'}
    };
  }
};
