<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Fab from '@/vue/common/buttons/Fab.vue';
import PeerSelector from '@components/vueTabs/PeerSelector.vue';
import {collectAddMembersSelection, getAddMembersInitialSelection} from '@components/vueTabs/addMembersModel';
import {PEER_SOURCE} from '@components/vueTabs/peerSelectorController';
import backend from '@backend';

const props = defineProps({
  payload: {type: Object, required: true},
  selectorControllerFactory: {type: Function, required: false},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const selected = shallowRef(getAddMembersInitialSelection(props.payload));
const submitting = ref(false);

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

const isPrivacy = computed(() => props.payload.type === 'privacy');
const selectorOptions = computed(() => ({
  channelPeerId: props.payload.channelParticipantsPeerId,
  contactsDialogFallback: isPrivacy.value && !props.payload.peerType,
  customLoader: props.payload.peerLoader,
  exceptSelf: props.payload.exceptSelf ?? (isPrivacy.value || !!props.payload.channelParticipantsPeerId || !!props.payload.peerLoader),
  filterPeerTypeBy: props.payload.filterPeerTypeBy ?? (isPrivacy.value ? ['isAnyGroup', 'isUser'] : undefined),
  initialSelected: selected.value,
  limit: props.payload.limit,
  participantFilterResult: props.payload.channelParticipantsUpdateFilter,
  peerTypes: props.payload.peerType || [
    props.payload.peerLoader ? PEER_SOURCE.CUSTOM : props.payload.channelParticipantsPeerId ? PEER_SOURCE.MEMBERS : isPrivacy.value ? PEER_SOURCE.DIALOGS : PEER_SOURCE.CONTACTS,
    ...((isPrivacy.value && !props.payload.peerLoader && !props.payload.channelParticipantsPeerId) ? [PEER_SOURCE.CONTACTS] : [])
  ],
  selfPeerId: backend.session.peekMyId()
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

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  props.tab.container.classList.add('add-members-container');
  props.payload.attachToPromise = attachToPromise;
});
onBeforeUnmount(() => {
  props.tab.container.classList.remove('add-members-container');
  lifecycle.dispose();
});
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
  Fab(
    v-if="payload.skippable || selected.length"
    icon="arrow_next"
    fixed
    :aria-label="t('Next')"
    :busy="submitting"
    :disabled="submitting"
    test-id="add-members-next"
    @click="onNext"
  )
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

@media (max-width: bp.$mobile-max) {
  .add-members-tab {
    height: 100%;
  }
}
</style>
