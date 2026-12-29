<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import rootScope from '@lib/rootScope';
import {getIconContent} from '@components/icon';
import PeerSelector from '@components/vueTabs/PeerSelector.vue';
import {collectAddMembersSelection, getAddMembersInitialSelection} from '@components/vueTabs/addMembersModel';

const props = defineProps({
  payload: {type: Object, required: true},
  selectorControllerFactory: {type: Function, required: false},
  tab: {type: Object, required: true}
});
const selected = shallowRef(getAddMembersInitialSelection(props.payload));
const submitting = ref(false);

const isPrivacy = computed(() => props.payload.type === 'privacy');
const selectorOptions = computed(() => ({
  channelPeerId: props.payload.channelParticipantsPeerId,
  contactsDialogFallback: isPrivacy.value && !props.payload.peerType,
  customLoader: props.payload.peerLoader,
  exceptSelf: props.payload.exceptSelf ?? (isPrivacy.value || !!props.payload.channelParticipantsPeerId || !!props.payload.peerLoader),
  filterPeerTypeBy: props.payload.filterPeerTypeBy ?? (isPrivacy.value ? ['isAnyGroup', 'isUser'] : undefined),
  initialSelected: selected.value,
  limit: props.payload.limit,
  managers: props.tab.managers,
  participantFilterResult: props.payload.channelParticipantsUpdateFilter,
  peerTypes: props.payload.peerType || [
    props.payload.peerLoader ? 'custom' : props.payload.channelParticipantsPeerId ? 'channelParticipants' : isPrivacy.value ? 'dialogs' : 'contacts',
    ...((isPrivacy.value && !props.payload.peerLoader && !props.payload.channelParticipantsPeerId) ? ['contacts'] : [])
  ],
  selfPeerId: rootScope.myId
}));

function attachToPromise(promise) {
  submitting.value = true;
  return Promise.resolve(promise).then((result) => {
    if(result !== false) props.tab.close();
    return result;
  }, () => {
    return false;
  }).finally(() => {
    submitting.value = false;
  });
}

function onSelectionChange(values) {
  selected.value = values;
}

function onNext() {
  if(submitting.value) return;
  const {peerIds, extras} = collectAddMembersSelection(selected.value);
  const result = props.payload.takeOut?.(peerIds, extras);
  if(result instanceof Promise) {
    void attachToPromise(result);
    return;
  }
  if(props.payload.skippable || result === undefined) props.tab.close();
}

onMounted(() => {
  props.tab.container.classList.add('add-members-container');
  props.payload.attachToPromise = attachToPromise;
});
onBeforeUnmount(() => props.tab.container.classList.remove('add-members-container'));
</script>

<template lang="pug">
.add-members-tab(data-testid="add-members-tab")
  PeerSelector(
    :checkbox-side="isPrivacy ? 'right' : 'left'"
    :controller-factory="selectorControllerFactory"
    :extra-items="payload.extraCategories || []"
    :extra-section-key="payload.extraCategoriesSectionLangKey"
    :middleware="tab.middleware"
    :options="selectorOptions"
    :placeholder="payload.placeholder || 'SearchPlaceholder'"
    @change="onSelectionChange"
    @limit="payload.limitCallback?.()"
  )
  button.add-members-next.btn-circle.btn-corner.z-depth-1(
    v-if="payload.skippable || selected.length"
    type="button"
    data-testid="add-members-next"
    :aria-busy="submitting"
    :disabled="submitting"
    @click="onNext"
  )
    span.tgico.tgico-arrow_next {{ getIconContent('arrow_next') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
:global(.add-members-container > .sidebar-content > .scrollable),
:global(.add-members-container > .sidebar-content > .scrollable > .vue-tab-host) {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.add-members-tab {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.add-members-next {
  bottom: var(--ds-space-4);
  inset-inline-end: var(--ds-space-4);
  position: fixed;
  z-index: 3;
}

@media (max-width: bp.$mobile-max) {
  .add-members-tab {
    height: 100%;
  }
}
</style>
