<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { getIconContent } from '@components/icon';
import { toastNew } from '@components/toast';
import { copyTextToClipboard } from '@helpers/clipboard';
import { createEditFolderController } from '@components/vueTabs/editFolderModel';
import { mountLegacyAnimation } from '@components/vueTabs/legacyAnimation';
import { createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent } from '@/vue/adapters';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    navigation: { type: Object, required: true },
    deleteFolder: { type: Function, required: true }
});
const INCLUDE_CATEGORIES = [
    { key: 'contacts', icon: 'newprivate', text: 'ChatList.Filter.Contacts' },
    { key: 'non_contacts', icon: 'noncontacts', text: 'ChatList.Filter.NonContacts' },
    { key: 'groups', icon: 'group', text: 'ChatList.Filter.Groups' },
    { key: 'broadcasts', icon: 'channel', text: 'ChatList.Filter.Channels' },
    { key: 'bots', icon: 'bots', text: 'ChatList.Filter.Bots' }
];
const EXCLUDE_CATEGORIES = [
    { key: 'exclude_muted', icon: 'mute', text: 'ChatList.Filter.MutedChats' },
    { key: 'exclude_archived', icon: 'archive', text: 'ChatList.Filter.Archive' },
    { key: 'exclude_read', icon: 'readchats', text: 'ChatList.Filter.ReadChats' }
];
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({
    filter: props.payload.initFilter || {
        _: 'dialogFilter',
        id: 0,
        title: { _: 'textWithEntities', text: '', entities: [] },
        pFlags: {},
        pinned_peers: [],
        include_peers: [],
        exclude_peers: [],
        pinnedPeerIds: [],
        includePeerIds: [],
        excludePeerIds: []
    },
    originalFilter: props.payload.initFilter || {},
    isReady: false,
    isNew: !((_a = props.payload.initFilter) === null || _a === void 0 ? void 0 : _a.id),
    isDirty: false,
    isSaving: false,
    isDeleting: false,
    includeCategoryKeys: [],
    excludeCategoryKeys: [],
    excludedPeersVisible: true,
    invites: [],
    inviteLimit: 0,
    invitePremiumLimit: 0,
    validationError: undefined
});
const stickerContainer = ref();
const nameInputHost = ref();
let animationCleanup;
let controller;
let nameInput;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function isActive(key) {
    var _a;
    languageVersion.value;
    return ((_a = snapshot.value.filter.pFlags) === null || _a === void 0 ? void 0 : _a[key]) === true;
}
function validationToast(error) {
    if (error === 'name')
        toastNew({ langPackKey: 'SharedFolder.Toast.NeedName' });
    else if (error === 'include')
        toastNew({ langPackKey: 'EditFolder.Toast.ChooseChat' });
    else if (error === 'types')
        toastNew({ langPackKey: 'SharedFolder.Toast.NoTypes' });
    else if (error === 'excluded')
        toastNew({ langPackKey: 'SharedFolder.Toast.NoExcluded' });
}
function showChatlistLimit() {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: showLimitPopup } = yield import('@components/popups/limit');
        showLimitPopup('chatlistInvites');
    });
}
function updateTitleFromInput() {
    if (nameInput)
        controller.setTitleValue(nameInput.richValue);
}
function toggleCategory(key) {
    controller.toggleCategory(key);
}
function openIncluded(type) {
    const filter = snapshot.value.filter;
    void props.navigation.openIncludedChats(filter, type, (nextFilter) => controller.setFilter(nextFilter));
}
function openSharedFolder(invite) {
    void props.navigation.openSharedFolder(snapshot.value.filter, invite);
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        const saved = yield controller.save();
        if (!saved)
            validationToast(snapshot.value.validationError);
        else
            props.tab.close();
    });
}
function deleteFolder() {
    return __awaiter(this, void 0, void 0, function* () {
        yield controller.deleteFolder();
        props.tab.close();
    });
}
function createInvite() {
    return __awaiter(this, void 0, void 0, function* () {
        if (snapshot.value.invites.length >= snapshot.value.inviteLimit) {
            void showChatlistLimit();
            return;
        }
        const invite = yield controller.createInvite();
        if (!invite) {
            if (snapshot.value.validationError === undefined && snapshot.value.invites.length >= snapshot.value.inviteLimit) {
                void showChatlistLimit();
            }
            else {
                validationToast(snapshot.value.validationError);
            }
            return;
        }
        openSharedFolder(invite);
    });
}
function deleteInvite(invite) {
    return __awaiter(this, void 0, void 0, function* () {
        yield controller.deleteInvite(invite);
    });
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        yield controller.load();
        if (lifecycle.disposed)
            return;
        yield nextTick();
        if (nameInputHost.value) {
            const { InputFieldEmoji } = yield import('@components/inputFieldEmoji');
            nameInput = new InputFieldEmoji({ label: 'FilterNameHint', maxLength: 12 });
            nameInput.container.classList.add('input-wrapper', 'folder-name-field');
            nameInput.setRichOriginalValue(controller.getSnapshot().filter.title);
            nameInput.input.dataset.testid = 'edit-folder-name';
            nameInput.input.setAttribute('aria-label', t('FilterNameHint'));
            nameInput.input.addEventListener('input', updateTitleFromInput);
            nameInputHost.value.append(nameInput.container);
        }
        if (!stickerContainer.value)
            return;
        try {
            animationCleanup = yield mountLegacyAnimation({
                animationData: props.payload.animationData,
                container: stickerContainer.value,
                isDisposed: () => lifecycle.disposed,
                loop: false,
                autoplay: false,
                width: 86,
                height: 86
            });
        }
        catch (error) {
            if (!lifecycle.disposed)
                console.error('edit folder animation error', error);
        }
    });
}
watch(() => [snapshot.value.isReady, snapshot.value.isNew, languageVersion.value], () => {
    if (!snapshot.value.isReady)
        return;
    props.tab.title.replaceChildren(t(snapshot.value.isNew ? 'FilterNew' : 'FilterHeaderEdit'));
}, { immediate: true });
onMounted(() => {
    props.tab.container.classList.add('edit-folder-container');
    controller = createEditFolderController({
        payload: props.payload,
        managers: props.tab.managers,
        deleteFolder: props.deleteFolder
    });
    snapshot.value = controller.getSnapshot();
    lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    }));
    subscribeToRootScopeEvent('filter_update', (filter) => {
        if (controller.getSnapshot().filter.id !== filter.id)
            return;
        controller.setFilter(filter);
        if (nameInput)
            nameInput.richValue = filter.title;
    }, lifecycle);
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
    }, lifecycle);
    void initialize().catch((error) => console.error('edit folder initialization error', error));
});
onBeforeUnmount(() => {
    props.tab.container.classList.remove('edit-folder-container');
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
    nameInput === null || nameInput === void 0 ? void 0 : nameInput.input.removeEventListener('input', updateTitleFromInput);
    nameInput === null || nameInput === void 0 ? void 0 : nameInput.cleanup();
    nameInput === null || nameInput === void 0 ? void 0 : nameInput.container.remove();
    lifecycle.dispose();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
});
const includePeerCount = computed(() => { var _a, _b; return ((_a = snapshot.value.filter.includePeerIds) === null || _a === void 0 ? void 0 : _a.length) || ((_b = snapshot.value.filter.include_peers) === null || _b === void 0 ? void 0 : _b.length) || 0; });</script>

<template lang="pug">
div.edit-folder-tab(data-testid="edit-folder-tab" :data-ready="snapshot.isReady" :data-mode="snapshot.isNew ? 'create' : 'edit'")
  Teleport(:to="props.tab.header")
    button.btn-icon.blue.btn-confirm(
      v-if="snapshot.isDirty"
      type="button"
      data-testid="edit-folder-save"
      :disabled="snapshot.isSaving"
      :aria-label="t('Save')"
      @click="save"
    )
      span.tgico.tgico-check {{ getIconContent('check') }}
    button.btn-icon.danger(
      v-if="!snapshot.isNew"
      type="button"
      data-testid="edit-folder-delete"
      :disabled="snapshot.isDeleting"
      :aria-label="t('FilterMenuDelete')"
      @click="deleteFolder"
    )
      span.tgico.tgico-delete {{ getIconContent('delete') }}

  template(v-if="snapshot.isReady")
    .sticker-container(ref="stickerContainer" data-testid="edit-folder-animation")
    .caption {{ t('FilterIncludeExcludeInfo') }}
    section.sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            div(ref="nameInputHost")

    section.sidebar-left-section-container.folder-list.folder-list-included(data-testid="edit-folder-included")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('FilterInclude') }}
            .folder-categories
              button.folder-category-button.btn.btn-primary.btn-transparent.primary(
                type="button"
                data-testid="edit-folder-add-included"
                @click="openIncluded('included')"
              )
                span.tgico.tgico-add {{ getIconContent('add') }}
                span {{ t('ChatList.Filter.Include.AddChat') }}
              button.folder-category-button.btn.btn-primary.btn-transparent(
                v-for="category in INCLUDE_CATEGORIES"
                :key="category.key"
                type="button"
                :data-testid="'edit-folder-category-' + category.key"
                :class="{'is-active': isActive(category.key)}"
                @click="toggleCategory(category.key)"
              )
                span.tgico(:class="'tgico-' + category.icon") {{ getIconContent(category.icon) }}
                span {{ t(category.text) }}
            .sidebar-left-section-caption {{ t('FilterIncludeInfo') }}
            .folder-selected-count(data-testid="edit-folder-include-count") {{ includePeerCount }}

    section.sidebar-left-section-container.folder-list.folder-list-excluded(
      v-if="snapshot.excludedPeersVisible"
      data-testid="edit-folder-excluded"
    )
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('FilterExclude') }}
            .folder-categories
              button.folder-category-button.btn.btn-primary.btn-transparent.primary(
                type="button"
                data-testid="edit-folder-add-excluded"
                @click="openIncluded('excluded')"
              )
                span.tgico.tgico-minus {{ getIconContent('minus') }}
                span {{ t('FilterRemoveChats') }}
              button.folder-category-button.btn.btn-primary.btn-transparent(
                v-for="category in EXCLUDE_CATEGORIES"
                :key="category.key"
                type="button"
                :data-testid="'edit-folder-category-' + category.key"
                :class="{'is-active': isActive(category.key)}"
                @click="toggleCategory(category.key)"
              )
                span.tgico(:class="'tgico-' + category.icon") {{ getIconContent(category.icon) }}
                span {{ t(category.text) }}
            .sidebar-left-section-caption {{ t('FilterExcludeInfo') }}

    section.sidebar-left-section-container.folder-list.folder-list-links(data-testid="edit-folder-invites")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('InviteLinks') }}
            .sidebar-left-section-caption {{ t('SharedFolder.Description') }}
            .folder-categories
              button.folder-category-button.btn.btn-primary.btn-transparent.primary(
                v-if="snapshot.invites.length < snapshot.invitePremiumLimit"
                type="button"
                data-testid="edit-folder-create-link"
                @click="createInvite"
              )
                span.tgico.tgico-add {{ getIconContent('add') }}
                span {{ t('SharedFolder.CreateLink') }}
            .folder-invite-list
              button.row.row-clickable.hover-effect(
                v-for="invite in snapshot.invites"
                :key="invite.url"
                type="button"
                :data-testid="'edit-folder-invite-' + invite.url"
                @click="openSharedFolder(invite)"
              )
                span.tgico.tgico-link {{ getIconContent('link') }}
                span.row-title {{ invite.title || invite.url }}
                span.row-title-right {{ invite.peers.length }}
                span.btn-icon(@click.stop.prevent="copyTextToClipboard(invite.url)")
                  span.tgico.tgico-copy {{ getIconContent('copy') }}
                span.btn-icon.danger(@click.stop.prevent="deleteInvite(invite)")
                  span.tgico.tgico-delete {{ getIconContent('delete') }}
</template>
