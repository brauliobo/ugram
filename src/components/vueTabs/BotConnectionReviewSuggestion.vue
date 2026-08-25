<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createI18nAdapter} from '@/vue/adapters';
import styles from '@components/sidebarLeft/pendingSuggestion.module.scss';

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
  button(
    v-if="isCollapsed"
    type="button"
    :class="[styles.collapsed, 'hover-danger-effect']"
    :aria-label="i18n.t('ChatAutomation.ConnectionReview.Title')"
    data-testid="chat-automation-review-expand"
    @click="expand"
  ) ⚠️
  div(v-else :class="styles.connectionReview" data-testid="chat-automation-connection-review")
    div(:class="styles.connectionReviewTitle")
      template(v-if="snapshot.reviews.length > 1") 1/{{ snapshot.reviews.length }}
      | {{ i18n.t('ChatAutomation.ConnectionReview.Title') }}
    div(:class="styles.connectionReviewText")
      SessionPeerTitle(:peer-id="snapshot.review.botId.toPeerId(false)" username)
      | &nbsp;{{ details(snapshot.review) ? i18n.t('ChatAutomation.ConnectionReview.Text', [details(snapshot.review)]) : i18n.t('ChatAutomation.ConnectionReview.TextNoLocation') }}
    div(:class="styles.connectionReviewActions")
      button.btn-primary.btn-transparent(
        type="button"
        :class="styles.connectionReviewButton"
        :disabled="snapshot.processing"
        :aria-busy="snapshot.processing"
        data-testid="chat-automation-review-confirm"
        @click="controller.perform('confirm')"
      ) {{ i18n.t('ChatAutomation.ConnectionReview.Confirm') }}
      button.btn-primary.btn-transparent.danger(
        type="button"
        :class="[styles.connectionReviewButton, styles.connectionReviewReject]"
        :disabled="snapshot.processing"
        :aria-busy="snapshot.processing"
        data-testid="chat-automation-review-reject"
        @click="controller.perform('reject')"
      ) {{ i18n.t('ChatAutomation.ConnectionReview.Reject') }}
</template>
