<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {Chat, DialogFilter, ExportedChatlistInvite, User} from '@layer';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import lottieLoader from '@lib/lottie/lottieLoader';
import type {
  SharedFolderController,
  SharedFolderPayload,
  SharedFolderPrimitives,
  SharedFolderSelector,
  SharedFolderTabBridge,
  SharedFolderManagers
} from '@components/vueTabs/sharedFolderModel';
import {createSharedFolderController} from '@components/vueTabs/sharedFolderModel';

const props = defineProps<{
  tab: SharedFolderTabBridge,
  payload: SharedFolderPayload,
  managers: SharedFolderManagers,
  bridge: SharedFolderPrimitives,
  loadAnimation?: (container: HTMLElement) => MaybePromise<(() => void) | undefined>,
  onDelete: () => void,
  onEdit: (chatlistInvite: ExportedChatlistInvite) => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef<ReturnType<SharedFolderController['getSnapshot']>>();
const selectorHost = ref<HTMLDivElement>();
const caption = ref<HTMLDivElement>();
const stickerContainer = ref<HTMLDivElement>();
const descriptionTitle = ref<HTMLSpanElement>();
const isReady = ref(false);
let selector: SharedFolderSelector;
const controller: SharedFolderController = createSharedFolderController({
  payload: props.payload,
  managers: props.managers,
  onDelete: props.onDelete,
  onEdit: props.onEdit
});
lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
  snapshot.value = nextSnapshot;
}));
let animationCleanup: (() => void) | undefined;
const renderedPeers = new Map<string, {container: HTMLElement, peer: Chat | User}>();

async function defaultAnimationLoader(container: HTMLElement) {
  const animationData = await lottieLoader.loadAnimationFromURLManually('Folders_Shared');
  if(lifecycle.disposed) return;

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

function t(key: Parameters<typeof i18nAdapter.t>[0], args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const isDirty = computed(() => !!snapshot.value?.isDirty);
const isBusy = computed(() => !!snapshot.value?.isSaving || !!snapshot.value?.isDeleting);
const description = computed(() => {
  const current = snapshot.value;
  if(!current) return '';
  if(!current.chatlistInvite) return t('SharedFolder.NoChats');
  return t('SharedFolder.Edit.Description', [current.titleText, t('Chats', [current.selectedCount])]);
});
const chatsTitle = computed(() => {
  languageVersion.value;
  const current = snapshot.value;
  if(!current || !current.chatlistInvite) return i18nAdapter.t('SharedFolder.NoChats.Title');
  return i18nAdapter.t('ChatsSelected', [current.selectedCount]);
});

function peerKey(peerId: PeerId | string) {
  return String(peerId);
}

function updateSelection() {
  controller.setSelection([...selector.selected]);
}

async function renderPeer(peerId: PeerId) {
  const peer = await controller.getPeer(peerId);
  if(lifecycle.disposed) return;

  const key = peerKey(peerId);
  const rendered = await props.bridge.renderDialog({
    peerId,
    container: selector.list,
    middleware: props.tab.middleware,
    selected: selector.selected.has(peerId),
    checkbox: selector.checkbox(selector.selected.has(peerId))
  });
  renderedPeers.set(key, {container: rendered.container, peer});
  const canSelect = controller.canSelectPeer(peer);
  if(!canSelect) rendered.container.classList.add('cant-select');

  let subtitle: Node;
  if(peer._ === 'user') {
    subtitle = document.createTextNode(t(peer.pFlags.bot ? 'SharedFolder.Cant.ShareBots' : 'SharedFolder.Cant.ShareUsers'));
  } else if(!canSelect) {
    subtitle = document.createTextNode(t('SharedFolder.Cant.Share'));
  } else {
    subtitle = await props.bridge.renderChatMembers(peer as Chat, props.tab.managers);
  }
  if(!lifecycle.disposed) rendered.subtitle.append(subtitle);
}

async function renderPeers(peerIds: PeerId[]) {
  await Promise.all(peerIds.map(renderPeer));
}

function installSelectionRules() {
  const add = selector.add.bind(selector);
  selector.add = (options) => {
    const peer = renderedPeers.get(peerKey(options.key))?.peer;
    const element = renderedPeers.get(peerKey(options.key))?.container;
    if(peer && element && !controller.canSelectPeer(peer)) {
      props.bridge.rejectSelection(element, peer);
      return false;
    }
    return add(options);
  };

  const remove = selector.remove.bind(selector);
  selector.remove = (key) => {
    if(selector.selected.size <= 1) {
      const element = renderedPeers.get(peerKey(key))?.container;
      if(element) props.bridge.rejectSelection(element, renderedPeers.get(peerKey(key))!.peer);
      return false;
    }
    return remove(key);
  };
}

async function confirmUnsaved() {
  if(!controller.isConfirmationNeeded()) return;
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  try {
    await confirmationPopup({
      descriptionLangKey: 'BotWebViewChangesMayNotBeSaved',
      button: {
        isDanger: true,
        langKey: 'BotWebViewCloseAnyway'
      }
    });
    return true;
  } catch{
    return false;
  }
}

async function save() {
  if(!isDirty.value || isBusy.value) return;
  try {
    await controller.save();
    props.tab.close();
  } catch(error) {
    console.error('shared folder edit error', error);
  }
}

async function initialize() {
  snapshot.value = controller.getSnapshot();
  selector = props.bridge.createSelector({
    appendTo: selectorHost.value!,
    middleware: props.tab.middleware,
    managers: props.tab.managers,
    onChange: updateSelection,
    renderResultsFunc: renderPeers,
    sectionName: document.createElement('span'),
    sectionCaption: 'SharedFolder.Edit.Subtitle'
  });
  selector.scrollable.attachBorderListeners(props.tab.container);
  selector.addInitial(snapshot.value.selectedPeerIds);
  installSelectionRules();

  const peerIds = snapshot.value.peerIdsToRender;
  const peers = await Promise.all(peerIds.map((peerId) => controller.getPeer(peerId)));
  const rankedPeerIds = peerIds
  .map((peerId, index) => ({peerId, peer: peers[index]}))
  .sort((left, right) => Number(controller.canSelectPeer(right.peer)) - Number(controller.canSelectPeer(left.peer)))
  .map(({peerId}) => peerId);
  await selector.renderResultsFunc(rankedPeerIds);
  if(lifecycle.disposed) return;

  if(caption.value && stickerContainer.value) {
    if(snapshot.value.chatlistInvite) {
      const inviteSection = props.bridge.createInviteLink({
        url: snapshot.value.chatlistInvite.url,
        listenerSetter: props.tab.listenerSetter,
        onDelete: async() => {
          await controller.deleteInvite();
          props.tab.close();
        }
      });
      selector.scrollable.prepend(stickerContainer.value, caption.value, inviteSection);
    } else {
      selector.scrollable.prepend(stickerContainer.value, caption.value);
    }
  }

  if(descriptionTitle.value) {
    const titleNode = await props.bridge.renderFolderTitle(snapshot.value.filter.title, props.tab.middleware);
    if(!lifecycle.disposed) descriptionTitle.value.replaceChildren(titleNode);
  }
  if(stickerContainer.value) {
    animationCleanup = await (props.loadAnimation || defaultAnimationLoader)(stickerContainer.value);
  }
  isReady.value = true;
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-folder-container', 'shared-folder-container');
  props.tab.setConfirmationGuard(confirmUnsaved);
  props.tab.listenerSetter.add(rootScope)('filter_update', (filter) => {
    if(filter._ === 'dialogFilterChatlist') controller.updateFilter(filter);
  });
  void initialize().catch((error) => console.error('shared folder initialization error', error));
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard(undefined);
  selector?.destroy();
  animationCleanup?.();
  controller.dispose();
  lifecycle.dispose();
  props.tab.container.classList.remove('edit-folder-container', 'shared-folder-container');
});
</script>

<template lang="pug">
div.shared-folder-tab(data-testid="shared-folder-tab" :data-ready="isReady" :data-dirty="isDirty")
  Teleport(:to="props.tab.header")
    button.btn-icon.btn-confirm.blue(
      v-if="props.payload.chatlistInvite"
      type="button"
      data-testid="shared-folder-confirm"
      :class="{'hide': !isDirty}"
      :disabled="isBusy"
      aria-label="Save shared folder"
      @click="save"
    )
      span.tgico.tgico-check {{ getIconContent('check') }}
  div.shared-folder-sticker(ref="stickerContainer" data-testid="shared-folder-sticker")
  div.caption(ref="caption" data-testid="shared-folder-description")
    span(v-if="props.payload.chatlistInvite") {{ description }}
    span(v-else) {{ description }}
    span.shared-folder-title(ref="descriptionTitle" aria-hidden="true")
  div.shared-folder-selector-host(ref="selectorHost" data-testid="shared-folder-selector")
  div.shared-folder-section-title(data-testid="shared-folder-chats-title") {{ chatsTitle }}
</template>
