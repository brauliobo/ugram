<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import rootScope from '@lib/rootScope';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { getIconContent } from '@components/icon';
import lottieLoader from '@lib/lottie/lottieLoader';
import { createSharedFolderController } from '@components/vueTabs/sharedFolderModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    bridge: { type: Object, required: true },
    loadAnimation: { type: Function, required: false },
    onDelete: { type: Function, required: true },
    onEdit: { type: Function, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef();
const selectorHost = ref();
const caption = ref();
const stickerContainer = ref();
const descriptionTitle = ref();
const isReady = ref(false);
let selector;
const controller = createSharedFolderController({
    payload: props.payload,
    managers: props.managers,
    onDelete: props.onDelete,
    onEdit: props.onEdit
});
lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
}));
let animationCleanup;
const renderedPeers = new Map();
function defaultAnimationLoader(container) {
    return __awaiter(this, void 0, void 0, function* () {
        const animationData = yield lottieLoader.loadAnimationFromURLManually('Folders_Shared');
        if (lifecycle.disposed)
            return;
        const player = yield animationData({
            container,
            loop: false,
            autoplay: true,
            width: 86,
            height: 86
        });
        yield lottieLoader.waitForFirstFrame(player);
        return () => player.remove();
    });
}
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
const isDirty = computed(() => { var _a; return !!((_a = snapshot.value) === null || _a === void 0 ? void 0 : _a.isDirty); });
const isBusy = computed(() => { var _a, _b; return !!((_a = snapshot.value) === null || _a === void 0 ? void 0 : _a.isSaving) || !!((_b = snapshot.value) === null || _b === void 0 ? void 0 : _b.isDeleting); });
const description = computed(() => {
    const current = snapshot.value;
    if (!current)
        return '';
    if (!current.chatlistInvite)
        return t('SharedFolder.NoChats');
    return t('SharedFolder.Edit.Description', [current.titleText, t('Chats', [current.selectedCount])]);
});
const chatsTitle = computed(() => {
    languageVersion.value;
    const current = snapshot.value;
    if (!current || !current.chatlistInvite)
        return i18nAdapter.t('SharedFolder.NoChats.Title');
    return i18nAdapter.t('ChatsSelected', [current.selectedCount]);
});
function peerKey(peerId) {
    return String(peerId);
}
function updateSelection() {
    controller.setSelection([...selector.selected]);
}
function renderPeer(peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        const peer = yield controller.getPeer(peerId);
        if (lifecycle.disposed)
            return;
        const key = peerKey(peerId);
        const rendered = yield props.bridge.renderDialog({
            peerId,
            container: selector.list,
            middleware: props.tab.middleware,
            selected: selector.selected.has(peerId),
            checkbox: selector.checkbox(selector.selected.has(peerId))
        });
        renderedPeers.set(key, { container: rendered.container, peer });
        const canSelect = controller.canSelectPeer(peer);
        if (!canSelect)
            rendered.container.classList.add('cant-select');
        let subtitle;
        if (peer._ === 'user') {
            subtitle = document.createTextNode(t(peer.pFlags.bot ? 'SharedFolder.Cant.ShareBots' : 'SharedFolder.Cant.ShareUsers'));
        }
        else if (!canSelect) {
            subtitle = document.createTextNode(t('SharedFolder.Cant.Share'));
        }
        else {
            subtitle = yield props.bridge.renderChatMembers(peer, props.tab.managers);
        }
        if (!lifecycle.disposed)
            rendered.subtitle.append(subtitle);
    });
}
function renderPeers(peerIds) {
    return __awaiter(this, void 0, void 0, function* () {
        yield Promise.all(peerIds.map(renderPeer));
    });
}
function installSelectionRules() {
    const add = selector.add.bind(selector);
    selector.add = (options) => {
        var _a, _b;
        const peer = (_a = renderedPeers.get(peerKey(options.key))) === null || _a === void 0 ? void 0 : _a.peer;
        const element = (_b = renderedPeers.get(peerKey(options.key))) === null || _b === void 0 ? void 0 : _b.container;
        if (peer && element && !controller.canSelectPeer(peer)) {
            props.bridge.rejectSelection(element, peer);
            return false;
        }
        return add(options);
    };
    const remove = selector.remove.bind(selector);
    selector.remove = (key) => {
        var _a;
        if (selector.selected.size <= 1) {
            const element = (_a = renderedPeers.get(peerKey(key))) === null || _a === void 0 ? void 0 : _a.container;
            if (element)
                props.bridge.rejectSelection(element, renderedPeers.get(peerKey(key)).peer);
            return false;
        }
        return remove(key);
    };
}
function confirmUnsaved() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!controller.isConfirmationNeeded())
            return;
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        try {
            yield confirmationPopup({
                descriptionLangKey: 'BotWebViewChangesMayNotBeSaved',
                button: {
                    isDanger: true,
                    langKey: 'BotWebViewCloseAnyway'
                }
            });
            return true;
        }
        catch (_a) {
            return false;
        }
    });
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!isDirty.value || isBusy.value)
            return;
        try {
            yield controller.save();
            props.tab.close();
        }
        catch (error) {
            console.error('shared folder edit error', error);
        }
    });
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        snapshot.value = controller.getSnapshot();
        selector = props.bridge.createSelector({
            appendTo: selectorHost.value,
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
        const peers = yield Promise.all(peerIds.map((peerId) => controller.getPeer(peerId)));
        const rankedPeerIds = peerIds
            .map((peerId, index) => ({ peerId, peer: peers[index] }))
            .sort((left, right) => Number(controller.canSelectPeer(right.peer)) - Number(controller.canSelectPeer(left.peer)))
            .map(({ peerId }) => peerId);
        yield selector.renderResultsFunc(rankedPeerIds);
        if (lifecycle.disposed)
            return;
        if (caption.value && stickerContainer.value) {
            if (snapshot.value.chatlistInvite) {
                const inviteSection = props.bridge.createInviteLink({
                    url: snapshot.value.chatlistInvite.url,
                    listenerSetter: props.tab.listenerSetter,
                    onDelete: () => __awaiter(this, void 0, void 0, function* () {
                        yield controller.deleteInvite();
                        props.tab.close();
                    })
                });
                selector.scrollable.prepend(stickerContainer.value, caption.value, inviteSection);
            }
            else {
                selector.scrollable.prepend(stickerContainer.value, caption.value);
            }
        }
        if (descriptionTitle.value) {
            const titleNode = yield props.bridge.renderFolderTitle(snapshot.value.filter.title, props.tab.middleware);
            if (!lifecycle.disposed)
                descriptionTitle.value.replaceChildren(titleNode);
        }
        if (stickerContainer.value) {
            animationCleanup = yield (props.loadAnimation || defaultAnimationLoader)(stickerContainer.value);
        }
        isReady.value = true;
    });
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-folder-container', 'shared-folder-container');
    props.tab.setConfirmationGuard(confirmUnsaved);
    props.tab.listenerSetter.add(rootScope)('filter_update', (filter) => {
        if (filter._ === 'dialogFilterChatlist')
            controller.updateFilter(filter);
    });
    void initialize().catch((error) => console.error('shared folder initialization error', error));
});
onBeforeUnmount(() => {
    props.tab.setConfirmationGuard(undefined);
    selector === null || selector === void 0 ? void 0 : selector.destroy();
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
    controller.dispose();
    lifecycle.dispose();
    props.tab.container.classList.remove('edit-folder-container', 'shared-folder-container');
});</script>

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
