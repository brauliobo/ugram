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
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { createRemovedUsersController } from '@components/vueTabs/removedUsersModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    sourceFactories: { type: Object, required: false },
    onError: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
    canChangePermissions: false,
    isLoading: true,
    isReady: false
});
const controller = createRemovedUsersController({
    tab: props.tab,
    payload: props.payload,
    sourceFactories: props.sourceFactories,
    getSubtitleForElement: (peerId) => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const participant = (_a = snapshot.value.selector) === null || _a === void 0 ? void 0 : _a.participants.get(peerId);
        if (!participant || participant._ !== 'channelParticipantBanned' || !participant.pFlags.left)
            return;
        return i18n('UserRemovedBy', [
            yield wrapPeerTitle({ peerId: participant.kicked_by.toPeerId(false) })
        ]);
    }),
    onError: (error) => {
        var _a;
        (_a = props.onError) === null || _a === void 0 ? void 0 : _a.call(props, error);
        if (!props.onError)
            console.error('removed users error', error);
    }
});
snapshot.value = controller.getSnapshot();
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const selectorTarget = computed(() => { var _a; return (_a = snapshot.value.selector) === null || _a === void 0 ? void 0 : _a.scrollable.container; });
onMounted(() => {
    const unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    lifecycle.onDispose(unsubscribe);
    void controller.start();
});
onBeforeUnmount(() => {
    controller.dispose();
    lifecycle.dispose();
});</script>

<template lang="pug">
div.removed-users-tab(data-testid="removed-users-tab" :data-ready="snapshot.isReady")
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.is-visible(
      v-if="snapshot.canChangePermissions"
      type="button"
      data-testid="removed-users-add"
      aria-label="Removed users"
      @click="controller.openAddParticipant()"
    )
      span.tgico.tgico-addmember_filled
  Teleport(v-if="selectorTarget" :to="selectorTarget")
    .sidebar-left-section-caption.sidebar-left-section-content(data-testid="removed-users-caption") {{ snapshot.caption ? t(snapshot.caption) : '' }}
</template>
