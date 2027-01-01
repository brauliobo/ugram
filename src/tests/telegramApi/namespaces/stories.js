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
  },

  'stories.getPeerStories'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    return {
      _: 'stories.peerStories',
      stories: {_: 'peerStories', peer: target, stories: []},
      ...world.peersIn(me, target)
    };
  }
};
