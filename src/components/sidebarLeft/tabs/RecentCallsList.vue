<script setup>
import RecentCallRow from '@components/sidebarLeft/tabs/RecentCallRow.vue';
import backend from '@backend';

defineProps({
  error: {type: Error, default: undefined},
  hasLoaded: {type: Boolean, required: true},
  isEnd: {type: Boolean, required: true},
  isLoading: {type: Boolean, required: true},
  messages: {type: Array, required: true},
  middleware: {type: [Function, Object], required: true},
  onLoadMore: {type: Function, required: true},
  onRedial: {type: Function, required: true},
  rowPresenter: {type: Object, default: undefined}
});

function messageKey(message) {
  const peerId = backend.model.message.peerId(message);
  return `${peerId?.isUser?.() ? 'user' : 'peer'}-${message.id}`;
}
</script>

<template lang="pug">
div.calls-list(data-testid="recent-calls-list")
  div.calls-list__label Recent Calls
  RecentCallRow(v-for="message in messages" :key="messageKey(message)" :message="message" :middleware="middleware" :on-redial="onRedial" :presenter="rowPresenter")
  div.sidebar-tab-state(v-if="isLoading && !messages.length" role="status" data-testid="calls-loading") Loading recent calls…
  div.sidebar-tab-state.sidebar-tab-state--error(v-else-if="error" role="alert" data-testid="calls-error")
    span Couldn’t load recent calls.
    button.sidebar-tab-retry(type="button" @click="onLoadMore()") Try again
  div.sidebar-tab-state(v-else-if="hasLoaded && !messages.length" role="status" data-testid="calls-empty") No recent calls
  button.calls-list__load-more(v-if="messages.length && !isEnd" type="button" :disabled="isLoading" data-testid="calls-load-more" @click="onLoadMore()") {{ isLoading ? 'Loading…' : 'Load more calls' }}
</template>
