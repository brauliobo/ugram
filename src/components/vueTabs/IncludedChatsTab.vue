<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AppSelectPeers from '@components/appSelectPeers';
import appDialogsManager from '@lib/appDialogsManager';
import { getMiddleware } from '@helpers/middleware';
import { REAL_FOLDERS } from '@appManagers/constants';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import { getIconContent } from '@components/icon';
import rootScope from '@lib/rootScope';
import apiManagerProxy from '@lib/apiManagerProxy';
import { createIncludedChatsController, getIncludedChatsCategories } from '@components/vueTabs/includedChatsModel';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import showLimitPopup from '@components/popups/limit';
const createLegacySelector = (options) => new AppSelectPeers(options);
const renderLegacyDialog = (_a) => __awaiter(void 0, [_a], void 0, function* ({ peerId, container, middleware, selected, createCheckbox }) {
    const dialogElement = appDialogsManager.addDialogNew({
        peerId,
        container,
        rippleEnabled: true,
        avatarSize: 'abitbigger',
        wrapOptions: { middleware }
    });
    dialogElement.container.dialogElement = dialogElement;
    dialogElement.dom.containerEl.append(createCheckbox(selected));
    return dialogElement.dom.lastMessageSpan;
});
const props = defineProps({
    tab: { type: Object, required: true },
    filter: { type: Object, required: true },
    type: { type: String, required: true },
    onSetFilter: { type: Function, required: true },
    selectorFactory: { type: Function, required: false, default: undefined },
    dialogRenderer: { type: Function, required: false, default: undefined },
    getAppConfig: { type: Function, required: false, default: undefined }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isReady = ref(false);
const isSaving = ref(false);
const snapshot = ref({ selected: [], peerIds: [], categoryKeys: [] });
const selectorHost = ref();
const categories = getIncludedChatsCategories(props.type);
let selector;
let selectorMiddleware;
let controller;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function isSelected(key) {
    languageVersion.value;
    return snapshot.value.selected.includes(key);
}
function onSelectorChange() {
    if (selector)
        controller.setPeerSelection(selector.getSelected());
}
function toggleCategory(key) {
    controller.toggle(key);
}
function save() {
    if (isSaving.value)
        return;
    isSaving.value = true;
    void controller.save()
        .then(() => {
        props.tab.close();
    })
        .catch((error) => console.error('included chats save error', error))
        .finally(() => {
        isSaving.value = false;
    });
}
function loadDialogsByFilters() {
    return __awaiter(this, void 0, void 0, function* () {
        const dialogsByFilters = new Map();
        const filters = yield props.tab.managers.filtersStorage.getDialogFilters();
        yield Promise.all(filters.filter((filter) => !REAL_FOLDERS.has(filter.id)).map((filter) => __awaiter(this, void 0, void 0, function* () {
            const dialogs = yield props.tab.managers.dialogsStorage.getFolderDialogs(filter.id);
            dialogsByFilters.set(filter, new Set(dialogs.map((dialog) => dialog.peerId)));
        })));
        return dialogsByFilters;
    });
}
function createDialogRenderer(dialogsByFilters) {
    const renderer = props.dialogRenderer || renderLegacyDialog;
    return (peerId) => __awaiter(this, void 0, void 0, function* () {
        const selected = selector.selected.has(peerId);
        const lastMessageSpan = yield renderer({
            peerId,
            container: selector.list,
            middleware: props.tab.middleware,
            selected,
            createCheckbox: (checked) => selector.checkbox(checked)
        });
        if (!lastMessageSpan)
            return;
        const folderTitles = yield Promise.all([...dialogsByFilters.entries()].map((_a) => __awaiter(this, [_a], void 0, function* ([filter, dialogs]) {
            if (!dialogs.has(peerId))
                return undefined;
            const span = document.createElement('span');
            span.append(yield wrapFolderTitle(filter.title, props.tab.middleware));
            return span;
        })));
        folderTitles.filter((element) => !!element).forEach((element) => lastMessageSpan.append(element));
    });
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        const filter = props.filter;
        const getAppConfig = props.getAppConfig || (() => apiManagerProxy.getAppConfig());
        const dialogsByFiltersPromise = loadDialogsByFilters();
        const appConfigPromise = getAppConfig();
        controller = createIncludedChatsController({
            filter,
            type: props.type,
            getInputPeerById: (peerId) => props.tab.managers.appPeersManager.getInputPeerById(peerId),
            onSetFilter: (nextFilter) => props.onSetFilter(nextFilter)
        });
        snapshot.value = controller.getSnapshot();
        lifecycle.onDispose(() => controller.dispose());
        lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
            snapshot.value = nextSnapshot;
        }));
        const [dialogsByFilters, appConfig] = yield Promise.all([dialogsByFiltersPromise, appConfigPromise]);
        if (lifecycle.disposed)
            return;
        const limit = rootScope.premium ? appConfig.dialog_filters_chats_limit_premium : appConfig.dialog_filters_chats_limit_default;
        controller.setLimit(limit || Number.MAX_SAFE_INTEGER);
        props.tab.listenerSetter.add(rootScope)('app_config', (nextConfig) => {
            controller.setLimit(rootScope.premium ? nextConfig.dialog_filters_chats_limit_premium : nextConfig.dialog_filters_chats_limit_default);
        });
        selectorMiddleware = getMiddleware();
        selector = (props.selectorFactory || createLegacySelector)({
            appendTo: selectorHost.value,
            middleware: selectorMiddleware.get(),
            managers: props.tab.managers,
            onChange: onSelectorChange,
            peerType: ['dialogs'],
            placeholder: 'Search',
            sectionNameLangPackKey: 'FilterChats',
            renderResultsFunc: (peerIds) => __awaiter(this, void 0, void 0, function* () {
                yield props.tab.managers.appUsersManager.getContacts();
                yield Promise.all(peerIds.map(createDialogRenderer(dialogsByFilters)));
            })
        });
        const initialPeerIds = snapshot.value.peerIds;
        selector.selected = new Set(initialPeerIds);
        const add = selector.add.bind(selector);
        selector.add = (options) => {
            if (!controller.canSelect(options.key)) {
                void showLimitPopup('folderPeers');
                return false;
            }
            return add(options);
        };
        selector.addInitial(initialPeerIds);
        isReady.value = true;
    });
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('included-chatlist-container');
    void initialize().catch((error) => console.error('included chats initialization error', error));
});
onBeforeUnmount(() => {
    selector === null || selector === void 0 ? void 0 : selector.destroy();
    selectorMiddleware === null || selectorMiddleware === void 0 ? void 0 : selectorMiddleware.destroy();
    props.tab.container.classList.remove('included-chatlist-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.included-chats-tab(data-testid="included-chats-tab" :data-mode="props.type" :data-ready="isReady")
  Teleport(:to="props.tab.header")
    button.btn-icon.btn-confirm.blue(
      v-if="props.type === 'excluded' || snapshot.selected.length"
      type="button"
      data-testid="included-chats-confirm"
      :disabled="isSaving"
      aria-label="Save included chats filter"
      @click="save"
    )
      span.tgico.tgico-check {{ getIconContent('check') }}
  .included-chats-categories.folder-categories(data-testid="included-chats-categories")
    button.btn-primary.btn-transparent.folder-category-button(
      v-for="category in categories"
      :key="category.key"
      type="button"
      :data-testid="'included-category-' + category.key"
      :data-peer-id="category.key"
      :aria-pressed="isSelected(category.key)"
      :class="{'is-active': isSelected(category.key)}"
      @click="toggleCategory(category.key)"
    )
      input(type="checkbox" tabindex="-1" :checked="isSelected(category.key)" aria-hidden="true" @click.stop="toggleCategory(category.key)")
      span.tgico(:class="'tgico-' + (isSelected(category.key) && category.icoFilled ? category.icoFilled : category.ico)") {{ getIconContent(isSelected(category.key) && category.icoFilled ? category.icoFilled : category.ico) }}
      span {{ t(category.text) }}
  div.included-chats-selector(ref="selectorHost" data-testid="included-chats-selector")
</template>
