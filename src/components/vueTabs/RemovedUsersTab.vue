<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import Fab from '@/vue/common/buttons/Fab.vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {i18n} from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {createRemovedUsersController} from '@components/vueTabs/removedUsersModel';
import backend from '@backend';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    sourceFactories: {type: Object, required: false},
    onError: {type: Function, required: false}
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
    getSubtitleForElement: async(peerId) => {
        var _a;
        const participant = (_a = snapshot.value.selector) === null || _a === void 0 ? void 0 : _a.participants.get(peerId);
        if(!backend.model.participant.isBanned(participant))
            return;
        return i18n('UserRemovedBy', [
            await wrapPeerTitle({peerId: backend.model.participant.removedByPeerId(participant)})
        ]);
    },
    onError: (error) => {
        var _a;
        (_a = props.onError) === null || _a === void 0 ? void 0 : _a.call(props, error);
        if(!props.onError)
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
});
</script>

<template lang="pug">
div.removed-users-tab(data-testid="removed-users-tab" :data-ready="snapshot.isReady")
  Teleport(:to="props.tab.content")
    Fab(
      v-if="snapshot.canChangePermissions"
      icon="addmember_filled"
      aria-label="Removed users"
      test-id="removed-users-add"
      @click="controller.openAddParticipant()"
    )
  Teleport(v-if="selectorTarget" :to="selectorTarget")
    .sidebar-left-section-caption.sidebar-left-section-content(data-testid="removed-users-caption") {{ snapshot.caption ? t(snapshot.caption) : '' }}
</template>
