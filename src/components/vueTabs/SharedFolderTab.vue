<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import rootScope from '@lib/rootScope';
import lottieLoader from '@lib/lottie/lottieLoader';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import FolderTitle from '@/vue/folders/FolderTitle.vue';
import SharedFolderPeerRow from '@components/vueTabs/SharedFolderPeerRow.vue';
import {createSharedFolderActions} from '@components/vueTabs/sharedFolderActions';
import {createSharedFolderController, SharedFolderRejection} from '@components/vueTabs/sharedFolderModel';
import backend from '@backend';
import {FolderKind} from '@backend/model';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  actions: {type: Object, required: false},
  loadAnimation: {type: Function, required: false},
  onDelete: {type: Function, required: true},
  onEdit: {type: Function, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const actions = {...createSharedFolderActions(), ...props.actions};
const languageVersion = ref(0);
const stickerContainer = shallowRef();
const snapshot = shallowRef({
  filter: props.payload.filter,
  chatlistInvite: props.payload.chatlistInvite,
  rows: [],
  selectedPeerIds: [],
  titleText: props.payload.filter.title.text,
  selectedCount: 0,
  isDirty: false,
  isLoading: true,
  isSaving: false,
  isDeleting: false,
  loadError: undefined,
  actionError: undefined
});
const isReady = ref(false);
const peerRows = new Map();
let animationCleanup;

const controller = createSharedFolderController({
  payload: props.payload,
  onDelete: props.onDelete,
  onEdit: props.onEdit
});
lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
  snapshot.value = nextSnapshot;
}));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const isBusy = computed(() => snapshot.value.isSaving || snapshot.value.isDeleting);
const description = computed(() => {
  if(!snapshot.value.chatlistInvite) return t('SharedFolder.NoChats');
  return t('SharedFolder.Edit.Description', [snapshot.value.titleText, t('Chats', [snapshot.value.selectedCount])]);
});
const chatsTitle = computed(() => {
  if(!snapshot.value.chatlistInvite) return t('SharedFolder.NoChats.Title');
  return t('ChatsSelected', [snapshot.value.selectedCount]);
});
const visibleError = computed(() => snapshot.value.loadError || snapshot.value.actionError);

async function defaultAnimationLoader(container) {
  const animationData = await lottieLoader.loadAnimationFromURLManually('Folders_Shared');
  if(lifecycle.disposed) return undefined;
  const player = await animationData({
    container,
    loop: false,
    autoplay: true,
    width: 86,
    height: 86
  });
  await lottieLoader.waitForFirstFrame(player);
  return () => player.remove();
}

function setPeerRow(peerId, value) {
  if(value) peerRows.set(String(peerId), value);
  else peerRows.delete(String(peerId));
}

function rejectionKey(rejection) {
  if(rejection === SharedFolderRejection.private || rejection === SharedFolderRejection.bot) return 'SharedFolder.Toast.NoPrivate';
  if(rejection === SharedFolderRejection.channel) return 'SharedFolder.Toast.NoAdminChannel';
  if(rejection === SharedFolderRejection.group) return 'SharedFolder.Toast.NoAdminGroup';
}

function togglePeer(row) {
  if(isBusy.value) return;
  const result = controller.togglePeer(row.peerId);
  if(result.changed) return;
  peerRows.get(String(row.peerId))?.reject();
  const langPackKey = rejectionKey(result.rejection);
  if(langPackKey) actions.notify(langPackKey);
}

function copyLink() {
  actions.copyLink(snapshot.value.chatlistInvite.url);
}

async function deleteLink() {
  if(isBusy.value) return;
  try {
    if(await controller.deleteInvite()) props.tab.close();
  } catch(error) {
    actions.notify('Error.AnError');
    actions.reportError('shared folder delete error', error);
  }
}

async function save() {
  if(!snapshot.value.isDirty || isBusy.value) return;
  try {
    if(await controller.save()) props.tab.close();
  } catch(error) {
    actions.notify('Error.AnError');
    actions.reportError('shared folder edit error', error);
  }
}

function retryLoad() {
  void controller.load();
}

async function confirmUnsaved() {
  if(!controller.isConfirmationNeeded()) return undefined;
  return actions.confirmUnsaved();
}

async function initialize() {
  const animationPromise = stickerContainer.value ?
    (props.loadAnimation || defaultAnimationLoader)(stickerContainer.value) :
    undefined;
  await controller.load();
  if(lifecycle.disposed) return;
  isReady.value = true;
  try {
    animationCleanup = await animationPromise;
  } catch(error) {
    if(!lifecycle.disposed) console.error('shared folder animation error', error);
  }
}

i18n.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-folder-container', 'shared-folder-container');
  props.tab.setConfirmationGuard(confirmUnsaved);
  props.tab.listenerSetter.add(rootScope)('filter_update', (filter) => {
    if(backend.model.dialog.folderKind(filter) === FolderKind.CHATLIST) void controller.updateFilter(filter);
  });
  void initialize();
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard(undefined);
  animationCleanup?.();
  controller.dispose();
  lifecycle.dispose();
  props.tab.container.classList.remove('edit-folder-container', 'shared-folder-container');
});
</script>

<template lang="pug">
.shared-folder-tab(
  data-testid="shared-folder-tab"
  :data-ready="isReady"
  :data-dirty="snapshot.isDirty"
  :aria-busy="snapshot.isLoading || isBusy"
)
  Teleport(:to="props.tab.header")
    button.btn-icon.btn-confirm.blue(
      v-if="snapshot.chatlistInvite"
      type="button"
      data-testid="shared-folder-confirm"
      :class="{hide: !snapshot.isDirty}"
      :disabled="isBusy"
      :aria-label="t('Save')"
      @click="save"
    )
      Icon(name="check" size="lg")

  .sticker-container(ref="stickerContainer" data-testid="shared-folder-sticker" aria-hidden="true")

  .shared-folder-heading
    h2.shared-folder-title(data-testid="shared-folder-title")
      FolderTitle(:title="snapshot.filter.title" :middleware="props.tab.middleware")
    p.caption(data-testid="shared-folder-description") {{ description }}

  section.sidebar-left-section-container.shared-folder-link-section(
    v-if="snapshot.chatlistInvite"
    data-testid="shared-folder-invite-link"
    :aria-label="t('InviteLink')"
  )
    .sidebar-left-section
      .sidebar-left-section-content
        .shared-folder-link-card
          button.shared-folder-copy-link(
            type="button"
            data-testid="shared-folder-copy-link"
            :aria-label="t('CopyLink')"
            @click="copyLink"
          ) {{ snapshot.chatlistInvite.url.replace(/^https?:\/\//, '') }}
          button.btn-icon(
            type="button"
            data-testid="shared-folder-copy-link-icon"
            :aria-label="t('CopyLink')"
            @click="copyLink"
          )
            Icon(name="copy" size="lg")
          button.btn-icon.danger(
            type="button"
            data-testid="shared-folder-delete-link"
            :disabled="isBusy"
            :aria-label="t('DeleteLink')"
            @click="deleteLink"
          )
            Icon(name="delete" size="lg" danger)

  section.shared-folder-selector(data-testid="shared-folder-selector" :aria-labelledby="'shared-folder-chats-title'")
    h3.sidebar-left-section-name#shared-folder-chats-title(data-testid="shared-folder-chats-title") {{ chatsTitle }}
    p.sidebar-left-section-caption {{ t('SharedFolder.Edit.Subtitle') }}

    StateBlock(
      v-if="snapshot.isLoading && !snapshot.rows.length"
      kind="loading"
      :message="t('Loading')"
      test-id="shared-folder-loading"
      compact
    )
    StateBlock(
      v-else-if="snapshot.loadError && !snapshot.rows.length"
      kind="error"
      :message="t('Error.AnError')"
      :action-label="t('Retry')"
      action-test-id="shared-folder-retry"
      test-id="shared-folder-load-error"
      compact
      @action="retryLoad"
    )
    .shared-folder-peer-list(v-else="" role="group")
      SharedFolderPeerRow(
        v-for="row in snapshot.rows"
        :key="String(row.peerId)"
        :ref="(value) => setPeerRow(row.peerId, value)"
        :row="row"
        :middleware="props.tab.middleware"
        @toggle="togglePeer"
      )

  p.shared-folder-action-error(
    v-if="snapshot.actionError"
    role="alert"
    data-testid="shared-folder-action-error"
  ) {{ t('Error.AnError') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.shared-folder-tab {
  box-sizing: border-box;
  margin: 0 auto;
  max-width: var(--ds-size-672);
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-8);
  width: 100%;
}

.shared-folder-heading {
  margin: 0 auto var(--ds-space-4-5);
  max-width: var(--ds-size-384);
  text-align: center;
}

.shared-folder-title {
  color: var(--primary-text-color);
  font-size: var(--type-title-size);
  line-height: var(--type-title-leading);
  margin: 0 0 var(--ds-space-1-5);
}

.shared-folder-heading .caption {
  margin: 0;
  max-width: none;
}

.shared-folder-link-section {
  margin-bottom: var(--ds-space-5);
}

.shared-folder-link-card {
  align-items: center;
  background: var(--background-color);
  border-radius: var(--border-radius);
  display: flex;
  min-height: var(--ds-space-12);
  padding-inline: var(--ds-space-4) var(--ds-space-1);
  width: 100%;
}

.shared-folder-copy-link {
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
  min-width: 0;
  overflow: hidden;
  padding: 0;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shared-folder-link-card .btn-icon {
  flex: 0 0 auto;
}

.shared-folder-selector {
  min-width: 0;
}

.shared-folder-selector .sidebar-left-section-name,
.shared-folder-selector .sidebar-left-section-caption {
  padding-inline: var(--ds-space-3);
}

.shared-folder-peer-list {
  overflow: hidden;
}

.shared-folder-action-error {
  color: var(--danger-color);
  padding: var(--ds-space-6) var(--ds-space-3);
  text-align: center;
}

@media (max-width: bp.$mobile-max) {
  .shared-folder-tab {
    max-width: none;
    padding-inline: 0;
  }

  .shared-folder-heading,
  .shared-folder-link-section,
  .shared-folder-selector > :not(.shared-folder-peer-list) {
    margin-inline: var(--ds-space-4);
  }

  .shared-folder-link-section {
    width: auto;
  }
}

@media (min-width: bp.$mobile-min) and (max-width: bp.$tablet-lg) {
  .shared-folder-tab {
    max-width: var(--ds-size-600);
    padding-inline: var(--ds-space-6);
  }
}
</style>
