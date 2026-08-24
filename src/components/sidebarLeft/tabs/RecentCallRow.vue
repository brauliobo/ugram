<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Message} from '@layer';
import {avatarNew} from '@components/avatarNew';
import {getMiddleware} from '@helpers/middleware';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {formatDateAccordingToTodayNew} from '@helpers/date';
import {getCallAction, getCallPeerId, getCallStatus, getCallStatusClass} from '@components/sidebarLeft/tabs/callsModel';
import {getIconContent} from '@components/icon';

const props = defineProps<{message: Message, onRedial: (message: Message) => void}>();
const title = ref('');
const avatarHost = ref<HTMLDivElement>();
const middleware = getMiddleware();
let avatar: ReturnType<typeof avatarNew>;

onMounted(async() => {
  const peerId = getCallPeerId(props.message);
  title.value = await getPeerTitle({peerId, plainText: true});
  avatar = avatarNew({peerId, size: 48, middleware});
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
    div.calls-row__subtitle(:class="`calls-row__subtitle--${getCallStatusClass(props.message)}`")
      span.tgico.calls-row__status-icon(v-html="getIconContent(getCallAction(props.message)?.pFlags.video ? 'videocamera' : 'phone')")
      span {{ getCallStatus(props.message) }}
      span(v-if="getCallAction(props.message)?.duration") {{ ` (${getCallAction(props.message)?.duration}s)` }}
  time.calls-row__date {{ formatDateAccordingToTodayNew(new Date(props.message.date * 1000)) }}
</template>
