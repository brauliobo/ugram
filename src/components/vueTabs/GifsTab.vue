<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {onBeforeUnmount, onMounted} from 'vue';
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
function createMasonry() {
    return __awaiter(this, void 0, void 0, function* () {
        if(props.masonryFactory)
            return props.masonryFactory(gifsDiv, props.tab.scrollable);
        const [{default: GifsMasonry}] = yield Promise.all([
            import('@components/gifsMasonry')
        ]);
        return new GifsMasonry(gifsDiv, 'GIFS-SEARCH', props.tab.scrollable);
    });
}
function search(query_1) {
    return __awaiter(this, arguments, void 0, function* (query, newSearch = true) {
        if(!canLoadGifsPage(state))
            return;
        state.inFlight = true;
        if(!gifBotPeerId) {
            const user = yield manager.appUsersManager.resolveUsername('gif');
            if(!user || !user.id) {
                state.inFlight = false;
                return;
            }
            gifBotPeerId = user.id.toPeerId(false);
        }
        try {
            const {results, next_offset} = yield manager.appInlineBotsManager.getInlineResults(NULL_PEER_ID, gifBotPeerId, query, state.nextOffset);
            const isCurrent = finishGifsPage(state, query, currentQuery, next_offset || '', results.length);
            if(!isCurrent || !gifsDiv)
                return;
            if(newSearch)
                gifsDiv.replaceChildren();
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
    });
}
function onGifsClick(event) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const target = (_a = event.target) === null || _a === void 0 ? void 0 : _a.closest('.gif');
        if(!target)
            return;
        const fileId = target.dataset.docId;
        if(!fileId || !props.navigation)
            return;
        const sent = yield props.navigation.sendDocument(fileId, target);
        const closeAfterSend = typeof props.navigation.closeAfterSend === 'function' ?
            yield props.navigation.closeAfterSend() :
            props.navigation.closeAfterSend;
        if(sent && closeAfterSend) {
            yield props.navigation.closeSidebar();
        }
    });
}
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    props.tab.container.id = 'search-gifs-container';
    gifsDiv = document.createElement('div');
    gifsDiv.className = 'gifs-masonry';
    gifsDiv.dataset.testid = 'gifs-results';
    gifsDiv.addEventListener('click', onGifsClick);
    props.tab.scrollable.append(gifsDiv);
    masonry = yield createMasonry();
    if(!masonry)
        return;
    const [{default: InputSearch}] = yield Promise.all([
        import('@components/inputSearch')
    ]);
    inputSearch = new InputSearch({
        placeholder: 'SearchGifsTitle',
        onChange: (value) => {
            currentQuery = value;
            reset();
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
        yield props.navigation.ensureSidebarOpen();
    if(!inputSearch || !masonry)
        return;
    void search('', true);
    props.tab.scrollable.onScrolledBottom = () => void search(inputSearch.value, false);
}));
onBeforeUnmount(() => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    reset();
    props.tab.scrollable.onScrolledBottom = null;
    gifsDiv === null || gifsDiv === void 0 ? void 0 : gifsDiv.removeEventListener('click', onGifsClick);
    (_a = masonry === null || masonry === void 0 ? void 0 : masonry.detach) === null || _a === void 0 ? void 0 : _a.call(masonry);
    gifsDiv === null || gifsDiv === void 0 ? void 0 : gifsDiv.remove();
    inputSearch === null || inputSearch === void 0 ? void 0 : inputSearch.remove();
    if(focusSearch)
        props.focusController?.clear(focusSearch);
    const {default: animationIntersector} = yield import('@components/animationIntersector');
    animationIntersector.checkAnimations(undefined, 'GIFS-SEARCH');
}));
</script>

<template lang="pug">
div.gifs-tab(data-testid="gifs-tab")
</template>
