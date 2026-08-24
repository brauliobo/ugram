<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { getIconContent } from '@components/icon';
import { createI18nAdapter } from '@/vue/adapters/i18n';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { createChatDiscussionController } from '@components/vueTabs/chatDiscussionModel';
const SessionAvatar = defineAsyncComponent(() => import('@components/vueTabs/SessionAvatar.vue'));
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    eventSource: { type: Object, required: false },
    navigation: { type: Object, required: false },
    createGroup: { type: Function, required: false },
    removeFromHistory: { type: Function, required: false },
    handleChannelsTooMuch: { type: Function, required: false },
    confirmLink: { type: Function, required: false },
    confirmUnlink: { type: Function, required: false },
    animationLoader: { type: Function, required: false },
    showAvatars: { type: Boolean, required: false },
    onError: { type: Function, required: false }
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
const stickerContainer = ref();
let animationCleanup;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function defaultOpenPeer(peerId) {
    return import('@lib/appImManager').then(({ default: appImManager }) => {
        appImManager.setInnerPeer({ peerId });
    });
}
function defaultLimitHandler(getPromise) {
    return import('@components/popups/channelsTooMuch').then(({ handleChannelsTooMuch }) => handleChannelsTooMuch(getPromise));
}
function defaultConfirmLink(details) {
    return __awaiter(this, void 0, void 0, function* () {
        const [{ default: confirmationPopup }, { default: wrapPeerTitle }] = yield Promise.all([
            import('@components/confirmationPopup'),
            import('@components/wrappers/peerTitle')
        ]);
        if (lifecycle.disposed)
            return false;
        const description = document.createDocumentFragment();
        description.append(i18nAdapter.t('Discussion.Set.Modal.Text.PublicChannelPublicGroup', [
            yield wrapPeerTitle({ peerId: details.groupId.toPeerId(true) }),
            yield wrapPeerTitle({ peerId: details.chatId.toPeerId(true) })
        ]));
        const lineBreak = document.createElement('br');
        if (!details.isPublicChannel) {
            description.append(lineBreak.cloneNode(), lineBreak.cloneNode(), i18nAdapter.t('Discussion.Set.PrivateChannel'));
        }
        if (!details.isPublicGroup) {
            description.append(lineBreak.cloneNode(), lineBreak.cloneNode(), i18nAdapter.t('Discussion.Set.PrivateGroup'));
        }
        if (details.hasHiddenPrehistory) {
            description.append(lineBreak.cloneNode(), lineBreak.cloneNode(), i18nAdapter.t('DiscussionLinkGroupAlertHistory'));
        }
        try {
            yield confirmationPopup({
                peerId: details.chatId.toPeerId(true),
                description,
                button: { langKey: 'DiscussionLinkGroup' }
            });
            return true;
        }
        catch (_a) {
            return false;
        }
    });
}
function defaultConfirmUnlink(details) {
    return __awaiter(this, void 0, void 0, function* () {
        const [{ default: confirmationPopup }, { default: wrapPeerTitle }] = yield Promise.all([
            import('@components/confirmationPopup'),
            import('@components/wrappers/peerTitle')
        ]);
        if (lifecycle.disposed)
            return false;
        try {
            yield confirmationPopup({
                descriptionLangKey: details.isBroadcast ? 'DiscussionUnlinkChannelAlert' : 'DiscussionUnlinkGroupAlert',
                descriptionLangArgs: [yield wrapPeerTitle({ peerId: details.linkedChatId.toPeerId(true) })],
                button: { langKey: 'DiscussionUnlink' }
            });
            return true;
        }
        catch (_a) {
            return false;
        }
    });
}
function defaultAnimationLoader(container) {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: lottieLoader } = yield import('@lib/lottie/lottieLoader');
        const animationData = yield lottieLoader.loadAnimationFromURLManually('UtyanDiscussion');
        if (lifecycle.disposed)
            return;
        const player = yield animationData({
            container,
            loop: true,
            autoplay: true,
            width: 120,
            height: 120
        });
        yield lottieLoader.waitForFirstFrame(player);
        return () => player.remove();
    });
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
        var _a;
        (_a = props.onError) === null || _a === void 0 ? void 0 : _a.call(props, error);
        if (!props.onError)
            console.error('chat discussion error', error);
    },
    close: props.tab.close
});
const visibleRows = computed(() => {
    const linkedChatId = snapshot.value.linkedChatId;
    if (!snapshot.value.isBroadcast || !linkedChatId)
        return snapshot.value.rows;
    return snapshot.value.rows.filter((row) => row.chatId === linkedChatId);
});
const captionKey = computed(() => {
    if (!snapshot.value.linkedChatId)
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
function showForumError(target) {
    return __awaiter(this, void 0, void 0, function* () {
        const [{ toastNew }, { default: shake }] = yield Promise.all([
            import('@components/toast'),
            import('@helpers/dom/shake')
        ]);
        if (lifecycle.disposed)
            return;
        toastNew({ langPackKey: 'ChannelTopicsDiscussionForbidden' });
        shake(target);
    });
}
function onRowClick(row, event) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const target = event.currentTarget;
        if (snapshot.value.linkedChatId) {
            yield (((_a = props.navigation) === null || _a === void 0 ? void 0 : _a.openPeer) || defaultOpenPeer)(row.peerId);
            return;
        }
        const result = yield controller.link(row.chatId);
        if (result === 'forbidden')
            yield showForumError(target);
    });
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
function loadAnimation() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!stickerContainer.value)
            return;
        try {
            const cleanup = yield (props.animationLoader || defaultAnimationLoader)(stickerContainer.value);
            if (lifecycle.disposed) {
                if (cleanup)
                    cleanup();
                return;
            }
            animationCleanup = cleanup || undefined;
        }
        catch (error) {
            if (!lifecycle.disposed)
                console.error('chat discussion animation error', error);
        }
    });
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
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
    controller.dispose();
    props.tab.container.classList.remove('chat-folders-container', 'chat-discussion-container');
    lifecycle.dispose();
});</script>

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
