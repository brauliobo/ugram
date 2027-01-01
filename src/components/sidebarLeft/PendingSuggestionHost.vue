<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import backend from '@backend';
import PromotedChat from '@components/sidebarLeft/PromotedChat.vue';
import PendingSuggestion from '@components/sidebarLeft/PendingSuggestion.vue';
import {mountChatAutomationConnectionReview} from '@components/sidebarLeft/chatAutomationConnectionReview';

const props = defineProps({controller: {type: Object, required: true}});
const snapshot = ref(props.controller.getSnapshot());
const birthdayHost = ref();
const reviewHost = ref();
const genericKind = computed(() => ['frozen', 'notifications', 'passkey'].includes(snapshot.value.kind));
let unsubscribe;
let nestedUnmount;

function clearNested() {
  nestedUnmount?.();
  nestedUnmount = undefined;
  birthdayHost.value?.replaceChildren();
  reviewHost.value?.replaceChildren();
}

function mountNested() {
  clearNested();
  const kind = snapshot.value.kind;
  if(kind === 'bot' && reviewHost.value) {
    nestedUnmount = mountChatAutomationConnectionReview(reviewHost.value);
    return;
  }
  if((kind === 'birthdayContacts' || kind === 'birthdaySetup') && birthdayHost.value) {
    const suggestion = kind === 'birthdayContacts' ?
      props.controller.birthdaySuggestions.contacts :
      props.controller.birthdaySuggestions.setup;
    const element = suggestion?.component?.();
    if(element) birthdayHost.value.append(element);
  }
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
  document.body.classList.add('has-pending-suggestion');
  void nextTick(mountNested);
});
watch(() => snapshot.value.kind, () => void nextTick(mountNested));
onBeforeUnmount(() => {
  unsubscribe?.();
  clearNested();
  props.controller.dispose();
  document.body.classList.remove('has-pending-suggestion');
});
</script>

<template lang="pug">
PromotedChat(v-if="backend.supports('account.promo')" :collapsed="snapshot.collapsed")
template(v-if="genericKind")
  PendingSuggestion(:controller="controller" :kind="snapshot.kind")
.pending-suggestion-host(v-else-if="snapshot.kind === 'bot'" ref="reviewHost")
.pending-suggestion-host(v-else-if="snapshot.kind === 'birthdayContacts' || snapshot.kind === 'birthdaySetup'" ref="birthdayHost")
</template>

<style scoped>
.pending-suggestion-host {
  overflow: hidden;
  margin: var(--ds-space-2);
}

:global(.has-vertical-folders) .pending-suggestion-host {
  margin-bottom: 0;
}
</style>
