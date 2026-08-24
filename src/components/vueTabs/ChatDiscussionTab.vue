<script setup lang="ts">
import {computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {getIconContent} from '@components/icon';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import type {
  ChatDiscussionCreateGroup,
  ChatDiscussionController,
  ChatDiscussionLinkConfirmation,
  ChatDiscussionManagers,
  ChatDiscussionPayload,
  ChatDiscussionRow,
  ChatDiscussionSnapshot,
  ChatDiscussionTabBridge,
  ChatDiscussionUnlinkConfirmation
} from '@components/vueTabs/chatDiscussionModel';
import {createChatDiscussionController} from '@components/vueTabs/chatDiscussionModel';

type ChatDiscussionNavigation = {
  openPeer: (peerId: PeerId) => MaybePromise<void>
};

type ChatDiscussionAnimationLoader = (container: HTMLElement) => MaybePromise<(() => void) | void>;

const SessionAvatar = defineAsyncComponent(() => import('@components/vueTabs/SessionAvatar.vue'));

const props = defineProps<{
  tab: ChatDiscussionTabBridge,
  payload: ChatDiscussionPayload,
  managers: ChatDiscussionManagers,
  eventSource?: RootScopeEventSource,
  navigation?: ChatDiscussionNavigation,
  createGroup?: ChatDiscussionCreateGroup,
  removeFromHistory?: () => unknown,
  handleChannelsTooMuch?: (getPromise: () => Promise<unknown>) => Promise<unknown>,
  confirmLink?: (details: ChatDiscussionLinkConfirmation) => MaybePromise<boolean>,
  confirmUnlink?: (details: ChatDiscussionUnlinkConfirmation) => MaybePromise<boolean>,
  animationLoader?: ChatDiscussionAnimationLoader,
  showAvatars?: boolean,
  onError?: (error: unknown) => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managers = props.managers;
const snapshot = shallowRef<ChatDiscussionSnapshot>({
  status: 'loading',
  isLoading: true,
  isBroadcast: false,
  canChangeInfo: false,
  rows: []
});
const languageVersion = ref(0);
const stickerContainer = ref<HTMLDivElement>();
let animationCleanup: (() => void) | undefined;

function t(key: LangPackKey, args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function defaultOpenPeer(peerId: PeerId) {
  return import('@lib/appImManager').then(({default: appImManager}) => {
    appImManager.setInnerPeer({peerId});
  });
}

function defaultLimitHandler(getPromise: () => Promise<unknown>) {
  return import('@components/popups/channelsTooMuch').then(({handleChannelsTooMuch}) =>
    handleChannelsTooMuch(getPromise as () => Promise<ChatId>)
  );
}

async function defaultConfirmLink(details: ChatDiscussionLinkConfirmation) {
  const [{default: confirmationPopup}, {default: wrapPeerTitle}] = await Promise.all([
    import('@components/confirmationPopup'),
    import('@components/wrappers/peerTitle')
  ]);
  if(lifecycle.disposed) return false;

  const description = document.createDocumentFragment();
  description.append(
    i18nAdapter.t('Discussion.Set.Modal.Text.PublicChannelPublicGroup', [
      await wrapPeerTitle({peerId: details.groupId.toPeerId(true)}),
      await wrapPeerTitle({peerId: details.chatId.toPeerId(true)})
    ])
  );
  const lineBreak = document.createElement('br');
  if(!details.isPublicChannel) {
    description.append(lineBreak.cloneNode(), lineBreak.cloneNode(), i18nAdapter.t('Discussion.Set.PrivateChannel'));
  }
  if(!details.isPublicGroup) {
    description.append(lineBreak.cloneNode(), lineBreak.cloneNode(), i18nAdapter.t('Discussion.Set.PrivateGroup'));
  }
  if(details.hasHiddenPrehistory) {
    description.append(lineBreak.cloneNode(), lineBreak.cloneNode(), i18nAdapter.t('DiscussionLinkGroupAlertHistory'));
  }

  try {
    await confirmationPopup({
      peerId: details.chatId.toPeerId(true),
      description,
      button: {langKey: 'DiscussionLinkGroup'}
    });
    return true;
  } catch{
    return false;
  }
}

async function defaultConfirmUnlink(details: ChatDiscussionUnlinkConfirmation) {
  const [{default: confirmationPopup}, {default: wrapPeerTitle}] = await Promise.all([
    import('@components/confirmationPopup'),
    import('@components/wrappers/peerTitle')
  ]);
  if(lifecycle.disposed) return false;

  try {
    await confirmationPopup({
      descriptionLangKey: details.isBroadcast ? 'DiscussionUnlinkChannelAlert' : 'DiscussionUnlinkGroupAlert',
      descriptionLangArgs: [await wrapPeerTitle({peerId: details.linkedChatId.toPeerId(true)})],
      button: {langKey: 'DiscussionUnlink'}
    });
    return true;
  } catch{
    return false;
  }
}

async function defaultAnimationLoader(container: HTMLElement) {
  const {default: lottieLoader} = await import('@lib/lottie/lottieLoader');
  const animationData = await lottieLoader.loadAnimationFromURLManually('UtyanDiscussion');
  if(lifecycle.disposed) return;

  const player = await animationData({
    container,
    loop: true,
    autoplay: true,
    width: 120,
    height: 120
  });
  await lottieLoader.waitForFirstFrame(player);
  return () => player.remove();
}

const controller: ChatDiscussionController = createChatDiscussionController({
  payload: props.payload,
  managers,
  eventSource: props.eventSource,
  handleChannelsTooMuch: props.handleChannelsTooMuch || defaultLimitHandler,
  confirmLink: props.confirmLink || defaultConfirmLink,
  confirmUnlink: props.confirmUnlink || defaultConfirmUnlink,
  createGroup: props.createGroup,
  removeFromHistory: props.removeFromHistory,
  onError: (error) => {
    props.onError?.(error);
    if(!props.onError) console.error('chat discussion error', error);
  },
  close: props.tab.close
});

const visibleRows = computed(() => {
  const linkedChatId = snapshot.value.linkedChatId;
  if(!snapshot.value.isBroadcast || !linkedChatId) return snapshot.value.rows;
  return snapshot.value.rows.filter((row) => row.chatId === linkedChatId);
});

const captionKey = computed<LangPackKey>(() => {
  if(!snapshot.value.linkedChatId) return 'DiscussionChannelHelp3';
  return snapshot.value.isBroadcast ? 'DiscussionChannelGroupSetHelp2' : 'DiscussionGroupHelp';
});

const caption = computed(() => {
  const linkedRow = snapshot.value.rows.find((row) => row.chatId === snapshot.value.linkedChatId);
  const title = linkedRow ? rowTitle(linkedRow) : '';
  const args = snapshot.value.isBroadcast ? [title] : [snapshot.value.chatTitle || ''];
  return t(captionKey.value, snapshot.value.linkedChatId ? args : undefined);
});

const privateRowCaption = computed<LangPackKey>(() =>
  snapshot.value.isBroadcast ? 'DiscussionController.PrivateGroup' : 'DiscussionController.PrivateChannel'
);

const canCreateGroup = computed(() =>
  snapshot.value.isBroadcast && !snapshot.value.linkedChatId && snapshot.value.canChangeInfo
);

const canUnlink = computed(() =>
  snapshot.value.isBroadcast ? !!snapshot.value.linkedChatId && snapshot.value.canChangeInfo : !!snapshot.value.linkedChatId
);

const isBusy = computed(() => snapshot.value.isLoading || !!snapshot.value.busyAction);

function rowTitle(row: ChatDiscussionRow) {
  return 'title' in row.chat ? row.chat.title : '';
}

async function showForumError(target: HTMLElement) {
  const [{toastNew}, {default: shake}] = await Promise.all([
    import('@components/toast'),
    import('@helpers/dom/shake')
  ]);
  if(lifecycle.disposed) return;

  toastNew({langPackKey: 'ChannelTopicsDiscussionForbidden'});
  shake(target);
}

async function onRowClick(row: ChatDiscussionRow, event: Event) {
  const target = event.currentTarget as HTMLElement;
  if(snapshot.value.linkedChatId) {
    await (props.navigation?.openPeer || defaultOpenPeer)(row.peerId);
    return;
  }

  const result = await controller.link(row.chatId);
  if(result === 'forbidden') await showForumError(target);
}

function onUnlink() {
  void controller.unlink();
}

function onCreateGroup() {
  void controller.createGroup();
}

function retry() {
  void controller.load();
}

async function loadAnimation() {
  if(!stickerContainer.value) return;

  try {
    const cleanup = await (props.animationLoader || defaultAnimationLoader)(stickerContainer.value);
    if(lifecycle.disposed) {
      if(cleanup) cleanup();
      return;
    }
    animationCleanup = cleanup || undefined;
  } catch(error) {
    if(!lifecycle.disposed) console.error('chat discussion animation error', error);
  }
}

function updateTitle() {
  const titleKey = snapshot.value.isBroadcast ? 'DiscussionController.Channel.Title' : 'DiscussionController.Group.Title';
  props.tab.title.replaceChildren(document.createTextNode(t(titleKey)));
}

const unsubscribe = controller.subscribe((nextSnapshot) => {
  snapshot.value = nextSnapshot;
  updateTitle();
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  updateTitle();
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('chat-folders-container', 'chat-discussion-container');
  void controller.load();
  void loadAnimation();
});

onBeforeUnmount(() => {
  unsubscribe();
  animationCleanup?.();
  controller.dispose();
  props.tab.container.classList.remove('chat-folders-container', 'chat-discussion-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-discussion-tab(
  data-testid="chat-discussion-tab"
  :data-ready="snapshot.status === 'ready' ? 'true' : 'false'"
  :data-error="snapshot.error ? 'true' : 'false'"
  :aria-busy="isBusy"
)
  .sticker-container(ref="stickerContainer" data-testid="chat-discussion-animation")
  .caption(data-testid="chat-discussion-caption") {{ caption }}

  .chat-discussion-loading(v-if="snapshot.status === 'loading'" data-testid="chat-discussion-loading") {{ t('Loading') }}
  .chat-discussion-error(v-else-if="snapshot.status === 'error'" data-testid="chat-discussion-error" role="alert")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Error.AnError') }}
    button.btn-primary.btn-transparent.primary(type="button" data-testid="chat-discussion-retry" @click="retry") {{ t('Community.Retry') }}

  template(v-else)
    .sidebar-left-section-container(data-testid="chat-discussion-selection")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            ul.chatlist(data-testid="chat-discussion-list")
              li.chatlist-chat.row.row-clickable.hover-effect.row-with-padding.no-wrap(
                v-for="row in visibleRows"
                :key="String(row.peerId)"
                :data-peer-id="String(row.peerId)"
                :data-testid="`chat-discussion-row-${row.chatId}`"
                @click="onRowClick(row, $event)"
              )
                .row-media.row-media-abitbigger(v-if="props.showAvatars !== false")
                  SessionAvatar(:peer-id="row.peerId" :size="48" :middleware="props.tab.middleware")
                .row-title-row.row-row
                  .row-title {{ rowTitle(row) }}
                  .row-subtitle(v-if="row.username") @{{ row.username }}
                  .row-subtitle(v-else) {{ t(privateRowCaption) }}
            button.btn-primary.btn-transparent.primary(
              v-if="canCreateGroup"
              type="button"
              data-testid="chat-discussion-create-group"
              :disabled="isBusy"
              @click="onCreateGroup"
            )
              span.tgico.tgico-newgroup {{ getIconContent('newgroup') }}
              | {{ t('DiscussionCreateGroup') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t(snapshot.isBroadcast ? 'DiscussionChannelHelp2' : 'DiscussionGroupHelp2') }}

    .sidebar-left-section-container(v-if="canUnlink" data-testid="chat-discussion-unlink-section")
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.danger(
            type="button"
            data-testid="chat-discussion-unlink"
            :disabled="isBusy"
            @click="onUnlink"
          )
            span.tgico.tgico-delete {{ getIconContent('delete') }}
            | {{ t(snapshot.isBroadcast ? 'DiscussionUnlinkGroup' : 'DiscussionUnlinkChannel') }}
</template>
