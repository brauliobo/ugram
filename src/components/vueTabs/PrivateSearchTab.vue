<script setup>import { onBeforeUnmount, onMounted } from 'vue';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import AppSearch from '@components/appSearch';
import { createSearchGroup } from '@components/searchGroup';
import ButtonIcon from '@components/buttonIcon';
import InputSearch from '@components/inputSearch';
import showDatePickerPopup from '@components/popups/datePicker';
import rootScope from '@lib/rootScope';
import { getPrivateSearchQuery, getPrivateSearchThreadId } from '@components/vueTabs/privateSearchModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    searchFactory: { type: Function, required: false },
    openSidebar: { type: Function, required: false }
});
let inputSearch;
let appSearch;
let dateButton;
onMounted(() => {
    const query = getPrivateSearchQuery(props.payload);
    const threadId = getPrivateSearchThreadId(props.payload);
    const peerId = props.payload.peerId;
    props.tab.container.id = 'search-private-container';
    props.tab.container.classList.add('chatlist-container');
    inputSearch = new InputSearch({ placeholder: 'Search' });
    props.tab.title.replaceWith(inputSearch.container);
    dateButton = ButtonIcon('calendar sidebar-header-right');
    dateButton.dataset.testid = 'private-search-date';
    props.tab.header.append(dateButton);
    if (props.payload.onDatePick) {
        attachClickEvent(dateButton, () => {
            showDatePickerPopup({ initDate: new Date(), onPick: props.payload.onDatePick });
        }, { listenerSetter: props.tab.listenerSetter });
    }
    else {
        dateButton.classList.add('hide');
    }
    const searchContainer = document.createElement('div');
    searchContainer.className = 'chatlist-container';
    searchContainer.dataset.testid = 'private-search-tab';
    const scrollableContainer = props.tab.scrollable.container;
    if (scrollableContainer)
        scrollableContainer.replaceWith(searchContainer);
    else
        props.tab.container.append(searchContainer);
    appSearch = props.searchFactory ?
        props.searchFactory(searchContainer, inputSearch, props.tab.middleware) :
        new AppSearch(searchContainer, inputSearch, {
            messages: createSearchGroup({
                name: 'Chat.Search.PrivateSearch',
                type: 'messages',
                middleware: props.tab.middleware
            })
        }, props.tab.middleware, undefined, undefined, !!(peerId === rootScope.myId && threadId));
    if (query)
        inputSearch.inputField.setValueSilently(query);
    appSearch.beginSearch(peerId, threadId, query);
    if (props.openSidebar) {
        void props.openSidebar();
    }
    else {
        void import('@components/sidebarRight').then(({ default: appSidebarRight }) => {
            appSidebarRight.toggleSidebar(true);
        });
    }
});
onBeforeUnmount(() => {
    appSearch === null || appSearch === void 0 ? void 0 : appSearch.reset();
    const searchContainer = props.tab.container.querySelector('[data-testid="private-search-tab"]');
    searchContainer === null || searchContainer === void 0 ? void 0 : searchContainer.remove();
    dateButton === null || dateButton === void 0 ? void 0 : dateButton.remove();
    inputSearch === null || inputSearch === void 0 ? void 0 : inputSearch.container.remove();
    props.tab.container.classList.remove('chatlist-container');
    props.tab.container.removeAttribute('id');
});</script>

<template lang="pug">
div.private-search-tab
</template>
