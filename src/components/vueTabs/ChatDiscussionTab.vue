<script setup>
import {computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createChatDiscussionController} from '@components/vueTabs/chatDiscussionModel';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {appImManager} from '@lib/appImManagerInstance';
const SessionAvatar = defineAsyncComponent(() => import('@components/vueTabs/SessionAvatar.vue'));
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    eventSource: {type: Object, required: false},
    navigation: {type: Object, required: false},
    createGroup: {type: Function, required: false},
    removeFromHistory: {type: Function, required: false},
    handleChannelsTooMuch: {type: Function, required: false},
    confirmLink: {type: Function, required: false},
    confirmUnlink: {type: Function, required: false},
    animationLoader: {type: Function, required: false},
    showAvatars: {type: Boolean, required: false},
    onError: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managers = props.managers;
const snapshot = shallowRef({
    status: 'loading',
    isLoading: true,
    isBroadcast: false,
    canChangeInfo: false,
    rows: []
});
const languageVersion = ref(0);
const stickerContainer = shallowRef();
let animationCleanup;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function defaultOpenPeer(peerId) {
    return appImManager.setInnerPeer({peerId});
}
const defaultLimitHandler = handleChannelsTooMuch;
async function defaultConfirmLink(details) {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    if(lifecycle.disposed)
        return false;
    const description = document.createDocumentFragment();
    description.append(i18nAdapter.t('Discussion.Set.Modal.Text.PublicChannelPublicGroup', [
        await wrapPeerTitle({peerId: details.groupId.toPeerId(true)}),
        await wrapPeerTitle({peerId: details.chatId.toPeerId(true)})
    ]));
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
    }
    catch{
        return false;
    }
}
async function defaultConfirmUnlink(details) {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    if(lifecycle.disposed)
        return false;
    try {
        await confirmationPopup({
            descriptionLangKey: details.isBroadcast ? 'DiscussionUnlinkChannelAlert' : 'DiscussionUnlinkGroupAlert',
            descriptionLangArgs: [await wrapPeerTitle({peerId: details.linkedChatId.toPeerId(true)})],
            button: {langKey: 'DiscussionUnlink'}
        });
        return true;
    }
    catch{
        return false;
    }
}
async function defaultAnimationLoader(container) {
    const {default: lottieLoader} = await import('@lib/lottie/lottieLoader');
    const animationData = await lottieLoader.loadAnimationFromURLManually('UtyanDiscussion');
    if(lifecycle.disposed)
        return;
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
const controller = createChatDiscussionController({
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
        if(!props.onError)
            console.error('chat discussion error', error);
    },
    close: props.tab.close
});
const visibleRows = computed(() => {
    const linkedChatId = snapshot.value.linkedChatId;
    if(!snapshot.value.isBroadcast || !linkedChatId)
        return snapshot.value.rows;
    return snapshot.value.rows.filter((row) => row.chatId === linkedChatId);
});
const captionKey = computed(() => {
    if(!snapshot.value.linkedChatId)
        return 'DiscussionChannelHelp3';
    return snapshot.value.isBroadcast ? 'DiscussionChannelGroupSetHelp2' : 'DiscussionGroupHelp';
});
const caption = computed(() => {
    const linkedRow = snapshot.value.rows.find((row) => row.chatId === snapshot.value.linkedChatId);
    const title = linkedRow ? rowTitle(linkedRow) : '';
    const args = snapshot.value.isBroadcast ? [title] : [snapshot.value.chatTitle || ''];
    return t(captionKey.value, snapshot.value.linkedChatId ? args : undefined);
});
const privateRowCaption = computed(() => snapshot.value.isBroadcast ? 'DiscussionController.PrivateGroup' : 'DiscussionController.PrivateChannel');
const canCreateGroup = computed(() => snapshot.value.isBroadcast && !snapshot.value.linkedChatId && snapshot.value.canChangeInfo);
const canUnlink = computed(() => snapshot.value.isBroadcast ? !!snapshot.value.linkedChatId && snapshot.value.canChangeInfo : !!snapshot.value.linkedChatId);
const isBusy = computed(() => snapshot.value.isLoading || !!snapshot.value.busyAction);
function rowTitle(row) {
    return 'title' in row.chat ? row.chat.title : '';
}
async function showForumError(target) {
    const [{toastNew}, {default: shake}] = await Promise.all([
        import('@components/toast'),
        import('@helpers/dom/shake')
    ]);
    if(lifecycle.disposed)
        return;
    toastNew({langPackKey: 'ChannelTopicsDiscussionForbidden'});
    shake(target);
}
async function onRowClick(row, event) {
    const target = event.currentTarget;
    if(snapshot.value.linkedChatId) {
        await (props.navigation?.openPeer || defaultOpenPeer)(row.peerId);
        return;
    }
    const result = await controller.link(row.chatId);
    if(result === 'forbidden')
        await showForumError(target);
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
    if(!stickerContainer.value)
        return;
    try {
        const cleanup = await (props.animationLoader || defaultAnimationLoader)(stickerContainer.value);
        if(lifecycle.disposed) {
            if(cleanup)
                cleanup();
            return;
        }
        animationCleanup = cleanup || undefined;
    }
    catch(error) {
    if(!lifecycle.disposed)
        console.error('chat discussion animation error', error);
    }
}
let lastTitle;
function updateTitle() {
    const titleKey = snapshot.value.isBroadcast ? 'DiscussionController.Channel.Title' : 'DiscussionController.Group.Title';
    const nextTitle = t(titleKey);
    if(nextTitle === lastTitle)
        return;
    lastTitle = nextTitle;
    props.tab.title.replaceChildren(document.createTextNode(nextTitle));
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
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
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

  StateBlock(
    v-if="snapshot.status === 'loading'"
    kind="loading"
    :message="t('Loading')"
    test-id="chat-discussion-loading"
    compact
  )
  StateBlock(
    v-else-if="snapshot.status === 'error'"
    kind="error"
    :message="t('Error.AnError')"
    :action-label="t('Community.Retry')"
    action-test-id="chat-discussion-retry"
    test-id="chat-discussion-error"
    compact
    @action="retry"
  )

  template(v-else="")
    .sidebar-left-section-container(data-testid="chat-discussion-selection")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            ul.chatlist(data-testid="chat-discussion-list")
              li.chat-discussion-list-item(
                v-for="row in visibleRows"
                :key="String(row.peerId)"
              )
                Row(
                  clickable
                  single-line
                  :title="rowTitle(row)"
                  :subtitle="row.username ? `@${row.username}` : t(privateRowCaption)"
                  :data-peer-id="String(row.peerId)"
                  :test-id="`chat-discussion-row-${row.chatId}`"
                  @click="onRowClick(row, $event)"
                )
                  template(v-if="props.showAvatars !== false" #leading="")
                    SessionAvatar(:peer-id="row.peerId" :size="48" :middleware="props.tab.middleware")
            button.btn-primary.btn-transparent.primary(
              v-if="canCreateGroup"
              type="button"
              data-testid="chat-discussion-create-group"
              :disabled="isBusy"
              @click="onCreateGroup"
            )
              Icon(name="newgroup" size="lg")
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
            Icon(name="delete" size="lg" danger)
            | {{ t(snapshot.isBroadcast ? 'DiscussionUnlinkGroup' : 'DiscussionUnlinkChannel') }}
</template>

<style scoped>
.chat-discussion-list-item {
  list-style: none;
}
</style>
