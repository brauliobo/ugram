<script setup>import RecentCallRow from '@components/sidebarLeft/tabs/RecentCallRow.vue';
defineProps({
    messages: {type: Array, required: true},
    onRedial: {type: Function, required: true},
    rowPresenter: {type: Object, default: undefined}
});
</script>

<template lang="pug">
div.calls-list(data-testid="recent-calls-list")
  div.calls-list__label Recent Calls
  RecentCallRow(v-for="message in messages" :key="`${message.peer_id._}-${message.id}`" :message="message" :on-redial="onRedial" :presenter="rowPresenter")
  div.calls-list__empty(v-if="!messages.length") No recent calls
</template>
