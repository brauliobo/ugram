export const aiContract = Object.freeze({
  domain: 'ai',
  capability: 'ai',
  methods: Object.freeze([
    'composeMessageWithAi',
    'createTone',
    'deleteTone',
    'editTone',
    'fetchExample',
    'getToneBySlug',
    'getTones',
    'removeSavedTone',
    'saveTone'
  ])
});
