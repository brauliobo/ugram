<script setup lang="ts">
import type {Message} from '@layer';
import RecentCallRow from '@components/sidebarLeft/tabs/RecentCallRow.vue';

defineProps<{messages: Message[], onRedial: (message: Message) => void}>();
</script>

<template lang="pug">
div.calls-list(data-testid="recent-calls-list")
  div.calls-list__label Recent Calls
  RecentCallRow(v-for="message in messages" :key="`${message.peer_id._}-${message.id}`" :message="message" :on-redial="onRedial")
  div.calls-list__empty(v-if="!messages.length") No recent calls
</template>
