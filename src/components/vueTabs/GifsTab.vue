<script setup>import {onBeforeUnmount, onMounted} from 'vue';
import {NULL_PEER_ID} from '@appManagers/constants';
import {createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {canLoadGifsPage, createGifsSearchState, finishGifsPage, resetGifsSearchState} from '@components/vueTabs/gifsModel';
const props = defineProps({
    tab: {type: Object, required: true},
    managers: {type: Object, required: false},
    navigation: {type: Object, required: false},
    focusController: {type: Object, required: false},
    masonryFactory: {type: Function, required: false}
});
const i18n = createI18nAdapter();
const manager = props.managers || {
    appUsersManager: createManagerAccess().get('appUsersManager'),
    appInlineBotsManager: createManagerAccess().get('appInlineBotsManager')
};
const state = createGifsSearchState();
let inputSearch;
let gifsDiv;
let masonry;
let gifBotPeerId;
let currentQuery = '';
let focusSearch;
function reset() {
    resetGifsSearchState(state);
    masonry === null || masonry === void 0 ? void 0 : masonry.clear();
}
async function createMasonry() {
    if(props.masonryFactory)
        return props.masonryFactory(gifsDiv, props.tab.scrollable);
    const [{default: GifsMasonry}] = await Promise.all([
        import('@components/gifsMasonry')
    ]);
    return new GifsMasonry(gifsDiv, 'GIFS-SEARCH', props.tab.scrollable);
}
async function search(query, newSearch = true) {
    if(!canLoadGifsPage(state))
        return;
    state.inFlight = true;
    if(!gifBotPeerId) {
        const user = await manager.appUsersManager.resolveUsername('gif');
        if(!user || !user.id) {
            state.inFlight = false;
            return;
        }
        gifBotPeerId = user.id.toPeerId(false);
    }
    try {
        const {results, next_offset} = await manager.appInlineBotsManager.getInlineResults(NULL_PEER_ID, gifBotPeerId, query, state.nextOffset);
        const isCurrent = finishGifsPage(state, query, currentQuery, next_offset || '', results.length);
        if(!isCurrent || !gifsDiv)
            return;
        if(newSearch) {
            masonry?.clear();
            gifsDiv.replaceChildren();
        }
        results.forEach((result) => {
            if(result._ === 'botInlineMediaResult' && result.document) {
                masonry.add(result.document);
            }
        });
        props.tab.scrollable.onScroll();
    }
    catch(error) {
        state.inFlight = false;
        console.error('gifs loading error:', error);
    }
}
async function onGifsClick(event) {
    var _a;
    const target = (_a = event.target) === null || _a === void 0 ? void 0 : _a.closest('.gif');
    if(!target)
        return;
    const fileId = target.dataset.docId;
    if(!fileId || !props.navigation)
        return;
    const sent = await props.navigation.sendDocument(fileId, target);
    const closeAfterSend = typeof props.navigation.closeAfterSend === 'function' ?
        await props.navigation.closeAfterSend() :
        props.navigation.closeAfterSend;
    if(sent && closeAfterSend) {
        await props.navigation.closeSidebar();
    }
}
onMounted(async() => {
    props.tab.container.id = 'search-gifs-container';
    gifsDiv = document.createElement('div');
    gifsDiv.className = 'gifs-masonry';
    gifsDiv.dataset.testid = 'gifs-results';
    gifsDiv.addEventListener('click', onGifsClick);
    props.tab.scrollable.append(gifsDiv);
    masonry = await createMasonry();
    if(!masonry)
        return;
    const [{default: InputSearch}] = await Promise.all([
        import('@components/inputSearch')
    ]);
    inputSearch = new InputSearch({
        placeholder: 'SearchGifsTitle',
        onChange: (value) => {
            currentQuery = value;
            resetGifsSearchState(state);
            void search(value);
        }
    });
    inputSearch.input.dataset.testid = 'gifs-search';
    inputSearch.input.setAttribute('aria-label', i18n.t('SearchGifsTitle'));
    props.tab.title.replaceWith(inputSearch.container);
    focusSearch = () => inputSearch.input.focus();
    props.focusController?.set(focusSearch);
    focusSearch();
    if(props.navigation)
        await props.navigation.ensureSidebarOpen();
    if(!inputSearch || !masonry)
        return;
    void search('', true);
    props.tab.scrollable.onScrolledBottom = () => void search(inputSearch.value, false);
});
onBeforeUnmount(async() => {
    var _a;
    reset();
    props.tab.scrollable.onScrolledBottom = null;
    gifsDiv === null || gifsDiv === void 0 ? void 0 : gifsDiv.removeEventListener('click', onGifsClick);
    (_a = masonry === null || masonry === void 0 ? void 0 : masonry.detach) === null || _a === void 0 ? void 0 : _a.call(masonry);
    gifsDiv === null || gifsDiv === void 0 ? void 0 : gifsDiv.remove();
    inputSearch === null || inputSearch === void 0 ? void 0 : inputSearch.remove();
    if(focusSearch)
        props.focusController?.clear(focusSearch);
    const {default: animationIntersector} = await import('@components/animationIntersector');
    animationIntersector.checkAnimations(undefined, 'GIFS-SEARCH');
});
</script>

<template lang="pug">
div.gifs-tab(data-testid="gifs-tab")
</template>
