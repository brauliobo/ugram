<script setup>var _a;
import {BackendErrorKind} from '@backend/model';
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {toastNew} from '@components/toast';
import {copyTextToClipboard} from '@helpers/clipboard';
import {getIconForFilter} from '@components/sidebarLeft/foldersSidebarContent/utils';
import {DEFAULT_DIALOG_COLORS_FG} from '@helpers/peerColorPalette';
import FolderIconPicker from '@components/vueTabs/FolderIconPicker.vue';
import {createEditFolderController} from '@components/vueTabs/editFolderModel';
import {mountLegacyAnimation} from '@components/vueTabs/legacyAnimation';
import {createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import backend, {BACKEND_EVENTS} from '@backend';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: true},
    deleteFolder: {type: Function, required: true}
});
const INCLUDE_CATEGORIES = [
    {key: 'contacts', icon: 'newprivate', text: 'ChatList.Filter.Contacts'},
    {key: 'non_contacts', icon: 'noncontacts', text: 'ChatList.Filter.NonContacts'},
    {key: 'groups', icon: 'group', text: 'ChatList.Filter.Groups'},
    {key: 'broadcasts', icon: 'channel', text: 'ChatList.Filter.Channels'},
    {key: 'bots', icon: 'bots', text: 'ChatList.Filter.Bots'}
];
const EXCLUDE_CATEGORIES = [
    {key: 'exclude_muted', icon: 'mute', text: 'ChatList.Filter.MutedChats'},
    {key: 'exclude_archived', icon: 'archive', text: 'ChatList.Filter.Archive'},
    {key: 'exclude_read', icon: 'readchats', text: 'ChatList.Filter.ReadChats'}
];
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
    filter: props.payload.initFilter || backend.model.dialog.createEmptyFolder(),
    originalFilter: props.payload.initFilter || {},
    emoticon: ((_a = props.payload.initFilter) === null || _a === void 0 ? void 0 : _a.emoticon) || '',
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
const stickerContainer = shallowRef();
const nameInputHost = shallowRef();
let animationCleanup;
let controller;
let nameInput;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function isActive(key) {
    languageVersion.value;
    return backend.model.dialog.hasFolderFlag(snapshot.value.filter, key);
}
function validationToast(error) {
    if(error === 'name')
        toastNew({langPackKey: 'SharedFolder.Toast.NeedName'});
    else if(error === 'include')
        toastNew({langPackKey: 'EditFolder.Toast.ChooseChat'});
    else if(error === 'types')
        toastNew({langPackKey: 'SharedFolder.Toast.NoTypes'});
    else if(error === 'excluded')
        toastNew({langPackKey: 'SharedFolder.Toast.NoExcluded'});
}
async function showChatlistLimit() {
    const {default: showLimitPopup} = await import('@components/popups/limit');
    showLimitPopup('chatlistInvites');
}
function updateTitleFromInput() {
    if(nameInput)
        controller.setTitleValue(nameInput.richValue);
}
function setEmoticon(emoticon) {
    controller.setEmoticon(emoticon);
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
async function save() {
    try {
        const saved = await controller.save();
        if(!saved)
            validationToast(snapshot.value.validationError);
        else
            props.tab.close();
    } catch(error) {
        if(error)
            toastNew({langPackKey: 'Error.AnError'});
    }
}
async function deleteFolder() {
    try {
        await controller.deleteFolder();
        props.tab.close();
    } catch(error) {
        if(error)
            toastNew({langPackKey: 'Error.AnError'});
    }
}
async function createInvite() {
    if(snapshot.value.invites.length >= snapshot.value.inviteLimit) {
        void showChatlistLimit();
        return;
    }
    try {
        const invite = await controller.createInvite();
        if(!invite) {
            if(snapshot.value.validationError === undefined && snapshot.value.invites.length >= snapshot.value.inviteLimit) {
                void showChatlistLimit();
            }
            else {
                validationToast(snapshot.value.validationError);
            }
            return;
        }
        openSharedFolder(invite);
    } catch(error) {
        const kind = backend.model.error.kind(error);
        if(kind === BackendErrorKind.FOLDER_LIMIT || kind === BackendErrorKind.INVITE_LINK_LIMIT) {
            void showChatlistLimit();
        } else {
            toastNew({langPackKey: 'Error.AnError'});
        }
    }
}
async function deleteInvite(invite) {
    try {
        await controller.deleteInvite(invite);
    } catch{
        toastNew({langPackKey: 'Error.AnError'});
    }
}
async function initialize() {
    await controller.load();
    if(lifecycle.disposed)
        return;
    await nextTick();
    if(nameInputHost.value) {
        const {InputFieldEmoji} = await import('@components/inputFieldEmoji');
        nameInput = new InputFieldEmoji({label: 'FilterNameHint', maxLength: 12});
        nameInput.container.classList.add('input-wrapper', 'folder-name-field');
        nameInput.setRichOriginalValue(controller.getSnapshot().filter.title);
        nameInput.input.dataset.testid = 'edit-folder-name';
        nameInput.input.setAttribute('aria-label', t('FilterNameHint'));
        nameInput.input.addEventListener('input', updateTitleFromInput);
        nameInputHost.value.append(nameInput.container);
    }
    if(!stickerContainer.value)
        return;
    try {
        animationCleanup = await mountLegacyAnimation({
            animationData: props.payload.animationData,
            container: stickerContainer.value,
            isDisposed: () => lifecycle.disposed,
            loop: false,
            autoplay: false,
            width: 86,
            height: 86
        });
    }
    catch(error) {
        if(!lifecycle.disposed)
            console.error('edit folder animation error', error);
    }
}
watch([() => snapshot.value.isReady, () => snapshot.value.isNew, languageVersion], () => {
    if(!snapshot.value.isReady)
        return;
    props.tab.title.replaceChildren(t(snapshot.value.isNew ? 'FilterNew' : 'FilterHeaderEdit'));
}, {immediate: true});
onMounted(() => {
    props.tab.container.classList.add('edit-folder-container');
    controller = createEditFolderController({
        payload: props.payload,
        deleteFolder: props.deleteFolder
    });
    snapshot.value = controller.getSnapshot();
    lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    }));
    subscribeToRootScopeEvent(BACKEND_EVENTS.FILTER_UPDATE, (filter) => {
        if(controller.getSnapshot().filter.id !== filter.id)
            return;
        controller.setFilter(filter);
        if(nameInput)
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
const includePeerCount = computed(() => snapshot.value.filter.includePeerIds?.length || backend.model.dialog.folderPeers(snapshot.value.filter)?.included.length || 0);
const fallbackFolderIcon = computed(() => getIconForFilter(Object.assign(Object.assign({}, snapshot.value.filter), {emoticon: ''})));
</script>

<template lang="pug">
div.edit-folder-tab(data-testid="edit-folder-tab" :data-ready="snapshot.isReady" :data-mode="snapshot.isNew ? 'create' : 'edit'")
  Teleport(:to="props.tab.header")
    Button.btn-icon.blue.btn-confirm(
      v-if="snapshot.isDirty"
      variant="ghost"
      icon="check"
      icon-only
      test-id="edit-folder-save"
      :disabled="snapshot.isSaving"
      :aria-label="t('Save')"
      @click="save"
    )
    Button.btn-icon.danger(
      v-if="!snapshot.isNew"
      variant="danger"
      icon="delete"
      icon-only
      test-id="edit-folder-delete"
      :disabled="snapshot.isDeleting"
      :aria-label="t('FilterMenuDelete')"
      @click="deleteFolder"
    )

  template(v-if="snapshot.isReady")
    .sticker-container(ref="stickerContainer" data-testid="edit-folder-animation")
    .caption {{ t('FilterIncludeExcludeInfo') }}
    section.sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .folder-name-row
              FolderIconPicker(
                :model-value="snapshot.emoticon"
                :fallback-icon="fallbackFolderIcon"
                :disabled="snapshot.isSaving"
                @update:model-value="setEmoticon"
              )
              .folder-name-host(ref="nameInputHost")
            template(v-if="backend.supports('dialogs.folderTags') && backend.session.peekPremium()")
              .sidebar-left-h2.sidebar-left-section-name {{ t('FilterTagColor') }}
              .folder-tag-colors
                button.folder-tag-color(
                  v-for="(_, index) in DEFAULT_DIALOG_COLORS_FG"
                  :key="index"
                  type="button"
                  :aria-label="t('FilterTagColor') + ' ' + (index + 1)"
                  :aria-pressed="snapshot.filter.color === index"
                  :style="{backgroundColor: 'rgb(var(--peer-' + index + '-color-rgb))'}"
                  @click="controller.setColor(index)"
                )
                  Icon(v-if="snapshot.filter.color === index" name="check")
                button.folder-tag-color(
                  type="button"
                  :aria-label="t('FilterTagNoColor')"
                  :aria-pressed="snapshot.filter.color === undefined"
                  @click="controller.setColor(undefined)"
                )
                  Icon(name="close")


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
                Icon.tgico-add(name="add")
                span {{ t('ChatList.Filter.Include.AddChat') }}
              button.folder-category-button.btn.btn-primary.btn-transparent(
                v-for="category in INCLUDE_CATEGORIES"
                :key="category.key"
                type="button"
                :data-testid="'edit-folder-category-' + category.key"
                :class="{'is-active': isActive(category.key)}"
                @click="toggleCategory(category.key)"
              )
                Icon(:name="category.icon" :class="'tgico-' + category.icon")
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
                Icon.tgico-minus(name="minus")
                span {{ t('FilterRemoveChats') }}
              button.folder-category-button.btn.btn-primary.btn-transparent(
                v-for="category in EXCLUDE_CATEGORIES"
                :key="category.key"
                type="button"
                :data-testid="'edit-folder-category-' + category.key"
                :class="{'is-active': isActive(category.key)}"
                @click="toggleCategory(category.key)"
              )
                Icon(:name="category.icon" :class="'tgico-' + category.icon")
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
                Icon.tgico-add(name="add")
                span {{ t('SharedFolder.CreateLink') }}
            .folder-invite-list
              button.row.row-clickable.hover-effect(
                v-for="invite in snapshot.invites"
                :key="invite.url"
                type="button"
                :data-testid="'edit-folder-invite-' + invite.url"
                @click="openSharedFolder(invite)"
              )
                Icon.tgico-link(name="link")
                span.row-title {{ invite.title || invite.url }}
                span.row-title-right {{ invite.peers.length }}
                span.btn-icon(@click.stop.prevent="copyTextToClipboard(invite.url)")
                  Icon.tgico-copy(name="copy")
                span.btn-icon.danger(@click.stop.prevent="deleteInvite(invite)")
                  Icon.tgico-delete(name="delete")
</template>

<style scoped>
.folder-name-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
}

.folder-name-host {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
