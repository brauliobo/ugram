import {defineDomainContract, command, query} from './declare';

export const aiContract = defineDomainContract({
  domain: 'ai',
  methods: {
    composeMessageWithAi: command({feature: 'ai.compose'}),
    createTone: command({feature: 'ai.compose'}),
    deleteTone: command({feature: 'ai.compose'}),
    editTone: command({feature: 'ai.compose'}),
    fetchExample: query({feature: 'ai.compose'}),
    getToneBySlug: query({feature: 'ai.compose'}),
    getTones: query({feature: 'ai.compose'}),
    removeSavedTone: command({feature: 'ai.compose'}),
    saveTone: command({feature: 'ai.compose'})
  }
});
