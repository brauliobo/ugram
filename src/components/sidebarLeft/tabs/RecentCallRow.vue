<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {computed, onMounted, ref} from 'vue';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import CallIcon from '@components/sidebarLeft/tabs/CallIcon.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getCallPeerId, getCallPresentation} from '@components/sidebarLeft/tabs/callsModel';
const props = defineProps({
    message: {type: Object, required: true},
    middleware: {type: [Function, Object], required: true},
    onRedial: {type: Function, required: true},
    presenter: {type: Object, default: undefined}
});
const title = ref('');
const presentation = computed(() => getCallPresentation(props.message));
const avatarControllerFactory = props.presenter?.createAvatarController;
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    const peerId = getCallPeerId(props.message);
    title.value = props.presenter
        ? yield props.presenter.getTitle(peerId)
        : yield getPeerTitle({peerId, plainText: true});
}));
</script>

<template lang="pug">
button.calls-row(type="button" data-testid="call-row" :aria-label="`${presentation.status} call with ${title}${presentation.duration ? `, ${presentation.duration}` : ''}. Redial.`" @click="props.onRedial(props.message)")
  SessionAvatar.calls-row__avatar(:peer-id="getCallPeerId(message)" :size="48" :middleware="props.middleware" :controller-factory="avatarControllerFactory")
  div.calls-row__body
    div.calls-row__title {{ title }}
    div.calls-row__subtitle(:class="presentation.statusClass ? `calls-row__subtitle--${presentation.statusClass}` : undefined")
      CallIcon(:icon="presentation.statusIcon" :class="['calls-row__status-icon', `calls-row__status-icon--${presentation.statusClass}`]")
      span {{ presentation.status }}
      span(v-if="presentation.duration") {{ ` (${presentation.duration})` }}
  time.calls-row__date(:datetime="presentation.dateTime") {{ presentation.date }}
  CallIcon(:icon="presentation.icon" class="calls-row__redial-icon" aria-hidden="true")
</template>
