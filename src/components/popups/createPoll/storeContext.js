import lastItem from '@helpers/array/lastItem';
import track from '@helpers/solid/track';
import { oneDayInSeconds } from '@lib/constants';
import { createComputed, createContext, createResource, untrack, useContext } from 'solid-js';
import { createStore } from 'solid-js/store';
import { supportsVideoEncoding } from '@components/mediaEditor/support';
import { useCreatePollLimits } from './useCreatePollLimits';
import { checkOptionHasValue } from './utils';
export const CreatePollContext = createContext();
export const useCreatePollContext = () => useContext(CreatePollContext);
export const createPollStoreContextValue = (extra) => {
    const [store, setStore] = createStore({
        question: '',
        questionEntities: [],
        description: '',
        descriptionEntities: [],
        pollOptions: [
            {
                text: '',
                entities: []
            },
            {
                text: '',
                entities: []
            }
        ],
        showWhoVoted: true,
        allowMultipleAnswers: true,
        allowAddingOptions: true,
        allowRevoting: true,
        shuffleOptions: true,
        hasCorrectAnswer: false,
        restrictToSubscribers: false,
        limitByCountry: false,
        countriesIso2: [],
        durationLimited: false,
        timeLimit: { type: 'duration', duration: oneDayInSeconds },
        explanation: '',
        explanationEntities: [],
        hideResults: false
    });
    const { maxOptions } = useCreatePollLimits();
    createComputed(() => {
        if (store.allowMultipleAnswers)
            return;
        const firstChecked = untrack(() => store.pollOptions.findIndex((option) => option.checked));
        setStore('pollOptions', (option) => option.checked, 'checked', false);
        if (firstChecked !== -1) {
            setStore('pollOptions', firstChecked, 'checked', true);
        }
    });
    // Add an option to the end of the list when the last item has a value
    createComputed(() => {
        // track options and their texts
        for (const option of store.pollOptions) {
            track(() => option.text);
        }
        if (store.pollOptions.length && store.pollOptions.length < maxOptions() && checkOptionHasValue(lastItem(store.pollOptions))) {
            setStore('pollOptions', store.pollOptions.length, {
                text: '',
                entities: []
            });
            return;
        }
    });
    const [canEncodeVideoResource] = createResource(() => supportsVideoEncoding());
    const canEncodeVideo = () => canEncodeVideoResource.state === 'ready' && !!canEncodeVideoResource();
    return Object.assign({ store,
        setStore,
        canEncodeVideo }, extra);
};
