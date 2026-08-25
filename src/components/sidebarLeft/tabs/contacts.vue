<script setup vapor>import {onBeforeUnmount, onMounted, ref} from 'vue';
import appDialogsManager from '@lib/appDialogsManager';
import InputSearchElement from '@components/inputSearch';
import SortedUserList from '@components/sortedUserList';
import ButtonCorner from '@components/buttonCorner';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import showCreateContactPopup from '@components/popups/createContact';
import {getMiddleware} from '@helpers/middleware';
import {IS_MOBILE} from '@environment/userAgent';
import {canFocus} from '@helpers/dom/canFocus';
import windowSize from '@helpers/windowSize';
import rootScope from '@lib/rootScope';
import {createManagerAccess} from '@/vue/adapters';
import {createContactsController} from '@components/sidebarLeft/tabs/contactsController';
const props = defineProps({
    tab: {type: Object, required: true}
});
const listHost = ref();
const state = ref({isLoading: false, hasLoaded: false, isEmpty: false, error: undefined, query: undefined});
const middlewareHelper = getMiddleware();
const managerAccess = createManagerAccess(props.tab.managers);
const usersManager = managerAccess.get('appUsersManager');
let inputSearch;
let addButton;
let sortedUserList;
const list = {
    clear() {
        var _a;
        (_a = listHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren();
        sortedUserList = undefined;
    },
    create() {
        var _a;
        sortedUserList = new SortedUserList({
            managers: props.tab.managers,
            middleware: props.tab.middleware
        });
        sortedUserList.list.id = 'contacts';
        sortedUserList.list.classList.add('contacts-container');
        appDialogsManager.setListClickListener({
            list: sortedUserList.list,
            withContext: undefined,
            autonomous: true
        });
        (_a = listHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren(sortedUserList.list);
    },
    add(peerId) {
        sortedUserList === null || sortedUserList === void 0 ? void 0 : sortedUserList.add(peerId);
    },
    delete(peerId) {
        sortedUserList === null || sortedUserList === void 0 ? void 0 : sortedUserList.delete(peerId);
    }
};
const controller = createContactsController({
    getContactsPeerIds: (query, includeSaved, sortBy) => usersManager.getContactsPeerIds(query, includeSaved, sortBy),
    isContact: (userId) => usersManager.isContact(userId),
    list,
    getPageSize: () => windowSize.height / 56 * 1.25 | 0,
    eventSource: rootScope
});
const unsubscribe = controller.subscribe((snapshot) => {
    state.value = snapshot;
    inputSearch?.toggleLoading(snapshot.isLoading);
});
const retry = () => void controller.open(state.value.query);
onMounted(() => {
    props.tab.container.id = 'contacts-container';
    addButton = ButtonCorner({icon: 'add', className: 'is-visible'});
    addButton.type = 'button';
    addButton.tabIndex = 0;
    addButton.setAttribute('aria-label', 'Add contact');
    addButton.title = 'Add contact';
    props.tab.content.append(addButton);
    attachClickEvent(addButton, () => showCreateContactPopup(), {listenerSetter: props.tab.listenerSetter});
    inputSearch = new InputSearchElement({
        placeholder: 'Search',
        onChange: (value) => void controller.open(value)
    });
    inputSearch.input.setAttribute('aria-label', 'Search contacts');
    inputSearch.toggleLoading(state.value.isLoading);
    props.tab.title.replaceWith(inputSearch.container);
    props.tab.scrollable.onScrolledBottom = controller.loadMore;
    void controller.open();
    if(!IS_MOBILE && canFocus(true)) {
        inputSearch.input.focus();
    }
});
onBeforeUnmount(() => {
    controller.dispose();
    unsubscribe();
    props.tab.scrollable.onScrolledBottom = null;
    inputSearch === null || inputSearch === void 0 ? void 0 : inputSearch.remove();
    addButton === null || addButton === void 0 ? void 0 : addButton.remove();
    middlewareHelper.clean();
});
</script>

<template lang="pug">
div.contacts-tab(data-testid="contacts-tab" :aria-busy="state.isLoading")
  div.contacts-list-host(ref="listHost" data-testid="contacts-list")
  div.sidebar-tab-state(v-if="state.isLoading && !state.hasLoaded" role="status" data-testid="contacts-loading") Loading contacts…
  div.sidebar-tab-state.sidebar-tab-state--error(v-else-if="state.error" role="alert" data-testid="contacts-error")
    span Couldn’t load contacts.
    button.sidebar-tab-retry(type="button" @click="retry") Try again
  div.sidebar-tab-state(v-else-if="state.hasLoaded && state.isEmpty" role="status" data-testid="contacts-empty") {{ state.query ? 'No contacts found' : 'No contacts yet' }}
</template>
