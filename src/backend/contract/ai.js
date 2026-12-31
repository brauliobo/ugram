import {defineDomainContract, command, query} from './declare';

export const aiContract = defineDomainContract({
  domain: 'ai',
  methods: {
    composeMessageWithAi: command({feature: 'ai'}),
    createTone: command({feature: 'ai'}),
    deleteTone: command({feature: 'ai'}),
    editTone: command({feature: 'ai'}),
    fetchExample: query({feature: 'ai'}),
    getToneBySlug: query({feature: 'ai'}),
    getTones: query({feature: 'ai'}),
    removeSavedTone: command({feature: 'ai'}),
    saveTone: command({feature: 'ai'})
  }
});
