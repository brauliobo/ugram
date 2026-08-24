<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {Message} from '@layer';
import {avatarNew} from '@components/avatarNew';
import {getMiddleware} from '@helpers/middleware';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import CallIcon from '@components/sidebarLeft/tabs/CallIcon.vue';
import {getCallPeerId, getCallPresentation} from '@components/sidebarLeft/tabs/callsModel';

const props = defineProps<{message: Message, onRedial: (message: Message) => void}>();
const title = ref('');
const avatarHost = ref<HTMLDivElement>();
const middleware = getMiddleware();
const presentation = computed(() => getCallPresentation(props.message));
let avatar: ReturnType<typeof avatarNew>;

onMounted(async() => {
  const peerId = getCallPeerId(props.message);
  title.value = await getPeerTitle({peerId, plainText: true});
  avatar = avatarNew({peerId, size: 48, middleware: middleware.get()});
  avatarHost.value?.append(avatar.node);
});

onBeforeUnmount(() => {
  middleware.destroy();
});
</script>

<template lang="pug">
button.calls-row(type="button" data-testid="call-row" @click="props.onRedial(props.message)")
  div.calls-row__avatar(ref="avatarHost")
  div.calls-row__body
    div.calls-row__title {{ title }}
    div.calls-row__subtitle(:class="presentation.statusClass ? `calls-row__subtitle--${presentation.statusClass}` : undefined")
      CallIcon(:icon="presentation.icon" class="calls-row__status-icon")
      span {{ presentation.status }}
      span(v-if="presentation.duration") {{ ` (${presentation.duration})` }}
  time.calls-row__date {{ presentation.date }}
</template>
