export const statisticsContract = Object.freeze({
  domain: 'statistics',
  capability: 'statistics',
  methods: Object.freeze([
    'getBroadcastStats',
    'getMegagroupStats',
    'getMessageStats',
    'getPollStats',
    'getStoryStats',
    'loadAsyncGraph'
  ])
});
