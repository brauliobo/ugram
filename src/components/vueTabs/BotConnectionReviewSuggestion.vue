<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  collapsed: {type: Function, required: true},
  controller: {type: Object, required: true},
  expand: {type: Function, required: true}
});
const i18n = createI18nAdapter();
const snapshot = ref(props.controller.getSnapshot());
const isCollapsed = ref(props.collapsed());
let unsubscribe;
let unsubscribeCollapsed;

function details(review) {
  return [review.device, review.location].filter(Boolean).join(', ');
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
  unsubscribeCollapsed = props.collapsed.subscribe((next) => isCollapsed.value = next);
});
onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribeCollapsed?.();
});
</script>

<template lang="pug">
template(v-if="snapshot.review")
  button.bot-review-collapsed.hover-danger-effect(
    v-if="isCollapsed"
    type="button"
    :aria-label="i18n.t('ChatAutomation.ConnectionReview.Title')"
    data-testid="chat-automation-review-expand"
    @click="expand"
  ) ⚠️
  Stack.bot-review-card(v-else gap="xs" data-testid="chat-automation-connection-review")
    .bot-review-title
      template(v-if="snapshot.reviews.length > 1") 1/{{ snapshot.reviews.length }}
      | {{ i18n.t('ChatAutomation.ConnectionReview.Title') }}
    .bot-review-text
      SessionPeerTitle(:peer-id="snapshot.review.botId.toPeerId(false)" username)
      | &nbsp;{{ details(snapshot.review) ? i18n.t('ChatAutomation.ConnectionReview.Text', [details(snapshot.review)]) : i18n.t('ChatAutomation.ConnectionReview.TextNoLocation') }}
    Stack.bot-review-actions(direction="row" gap="xs")
      Button.bot-review-button(
        variant="ghost"
        size="sm"
        :disabled="snapshot.processing"
        :aria-busy="snapshot.processing"
        test-id="chat-automation-review-confirm"
        @click="controller.perform('confirm')"
      ) {{ i18n.t('ChatAutomation.ConnectionReview.Confirm') }}
      Button.bot-review-button(
        variant="danger"
        size="sm"
        :disabled="snapshot.processing"
        :aria-busy="snapshot.processing"
        test-id="chat-automation-review-reject"
        @click="controller.perform('reject')"
      ) {{ i18n.t('ChatAutomation.ConnectionReview.Reject') }}
</template>

<style scoped>
.bot-review-collapsed {
  width: 100%;
  height: var(--ds-space-15);
  padding: 0;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: inherit;
  background: transparent;
  font-size: var(--ds-text-3xl);
  cursor: pointer;
}

.bot-review-card {
  border-radius: var(--border-radius);
  background-color: var(--light-filled-danger-color);
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-2);
  text-align: center;
}

.bot-review-title {
  color: var(--danger-color);
  font-size: var(--type-body-size);
  font-weight: var(--font-weight-bold);
  line-height: var(--type-body-leading);
}

.bot-review-text {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

.bot-review-actions {
  margin-top: var(--ds-space-1);
}

.bot-review-button {
  min-width: 0;
  flex: 1 1 0;
  height: var(--ds-space-9);
  font-size: var(--type-secondary-size);
}
</style>
