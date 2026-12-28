<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {SEND_PAID_REACTION_ANONYMOUS_PEER_ID} from '@appManagers/constants';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import ChatSendAs from '@components/chat/sendAs';
import Icon, {getIconContent} from '@components/icon';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import findAndSplice from '@helpers/array/findAndSplice';
import {easeOutCircApply} from '@helpers/easing/easeOutCirc';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import {useAppState} from '@stores/appState';
import useStars from '@stores/stars';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const sendAsContainerRef = ref(null);
const starsSliderValue = ref(0.1);
const senderTitles = ref({});
const balance = ref(0);
let unsubscribeStars;
let sendAs;

const closeIcon = getIconContent('close');
const starIcon = getIconContent('star');

const [appState] = useAppState();
const maximumStars = computed(() => appState.appConfig?.stars_paid_reaction_amount_max || 2500);
const message = computed(() => props.popupProps.message || {});
const defaultSendAs = computed(() => props.popupProps.defaultSendAs);

const baseTopSenders = computed(() => message.value?.reactions?.top_reactors?.slice() ?? []);
const myReactor = computed(() => baseTopSenders.value.find((sender) => sender.pFlags?.my));
const defaultSendAsPeerId = computed(() => (
  myReactor.value ? getPeerId(myReactor.value.peer_id) : rootScope.myId
));

function resolveInitialSendAsPeerId() {
  const privacy = defaultSendAs.value;
  if(!privacy || privacy._ === 'paidReactionPrivacyDefault') return rootScope.myId;
  if(privacy._ === 'paidReactionPrivacyAnonymous') return SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
  return getPeerId(privacy.peer);
}

const sendAsPeerId = ref(resolveInitialSendAsPeerId());
const showInTopSenders = ref(
  myReactor.value ?
    !myReactor.value.pFlags?.anonymous :
    defaultSendAs.value?._ !== 'paidReactionPrivacyAnonymous'
);

const starsCount = computed(() => {
  const v = easeOutCircApply(1 - starsSliderValue.value, 1);
  return Math.max(1, Math.round((1 - v) * maximumStars.value));
});

const topSendersWithMe = computed(() => {
  const list = baseTopSenders.value.slice();
  const existing = myReactor.value;
  findAndSplice(list, (sender) => sender.pFlags?.my);
  const currentSendAs = sendAsPeerId.value;
  const anonymous = currentSendAs === SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
  const peerObj = anonymous ? undefined : (
    currentSendAs === rootScope.myId ?
      {_: 'peerUser', user_id: rootScope.myId} :
      {_: 'peerChannel', channel_id: currentSendAs}
  );
  list.push({
    _: 'messageReactor',
    pFlags: {my: true, anonymous: anonymous || undefined},
    peer_id: peerObj,
    count: (existing?.count || 0) + starsCount.value
  });
  return list
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((sender, index) => ({
      key: sender.pFlags?.anonymous ? `anon-${index}` : `${getPeerId(sender.peer_id)}-${index}`,
      peerId: sender.peer_id ? getPeerId(sender.peer_id) : undefined,
      anonymous: !!sender.pFlags?.anonymous,
      count: sender.count
    }));
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function handleSliderInput(event) {
  const next = Number(event.target.value);
  if(!Number.isNaN(next)) {
    starsSliderValue.value = next;
  }
}

function handleShowInTopChange(event) {
  showInTopSenders.value = !!event.target.checked;
  const resolvedPeer = sendAs?.getSendAsPeerId?.() ?? defaultSendAsPeerId.value;
  sendAsPeerId.value = showInTopSenders.value ? resolvedPeer : SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
}

function openSender(sender) {
  if(sender.anonymous || !sender.peerId) return;
  appImManager.setInnerPeer({
    peerId: sender.peerId,
    stack: {
      peerId: props.popupProps.peerId,
      mid: props.popupProps.mid
    }
  });
  props.controller.hide();
}

function handleSend() {
  props.popupProps.chat?.sendReaction({
    sendAsPeerId: sendAsPeerId.value,
    message: message.value,
    reaction: {_: 'reactionPaid'},
    count: starsCount.value
  });
  props.controller.destroy();
}

async function resolveSenderTitles(items) {
  const missing = items
    .filter((item) => !item.anonymous && item.peerId && !senderTitles.value[item.peerId])
    .map((item) => item.peerId);
  if(!missing.length) return;
  const entries = await Promise.all(missing.map(async(peerId) => {
    const title = await wrapPeerTitle({peerId, plainText: true}).catch(() => String(peerId));
    return [peerId, typeof title === 'string' ? title : (title?.textContent || String(peerId))];
  }));
  senderTitles.value = {...senderTitles.value, ...Object.fromEntries(entries)};
}

watch(sendAsPeerId, (nextPeerId) => {
  if(myReactor.value && message.value?.peerId) {
    props.controller.managers.appReactionsManager.togglePaidReactionPrivacy(
      message.value.peerId,
      message.value.mid,
      nextPeerId
    );
  }
});

watch(topSendersWithMe, (items) => {
  void resolveSenderTitles(items);
}, {immediate: true});

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);

  const starsAccessor = useStars(false);
  balance.value = starsAccessor() ?? 0;
  unsubscribeStars = starsAccessor.subscribe?.((next) => {
    balance.value = next ?? 0;
  });

  if(sendAsContainerRef.value && message.value?.peerId) {
    sendAs = new ChatSendAs({
      managers: props.controller.managers,
      menuContainer: sendAsContainerRef.value,
      onReady: (el) => {
        sendAsContainerRef.value?.replaceChildren(el, Icon('down'));
      },
      onChange: (peerId) => {
        if(sendAsPeerId.value === SEND_PAID_REACTION_ANONYMOUS_PEER_ID) return;
        sendAsPeerId.value = peerId;
      },
      forPaidReaction: true,
      defaultPeerId: defaultSendAsPeerId.value
    });
    sendAs.setPeerId(message.value.peerId);
    sendAs.update(true);
  }
});

onBeforeUnmount(() => {
  unsubscribeStars?.();
  sendAs?.destroy?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
header.popup-header
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
    span.tgico(aria-hidden="true") {{ closeIcon }}
  .popup-stars-send-as(ref="sendAsContainerRef")
  .stars-balance
    .stars-balance-title {{ t('StarsBalance') }}
    .stars-balance-subtitle
      span.tgico.stars-star-icon(aria-hidden="true") {{ starIcon }}
      | {{ balance }}
.popup-body(data-testid="star-reaction-popup-content")
  .star-reaction-slider-wrap
    .popup-stars-slider-hint(data-testid="star-reaction-count")
      span.tgico.stars-star-icon(aria-hidden="true") {{ starIcon }}
      strong {{ starsCount }}
    input.star-reaction-range(
      type="range"
      min="0"
      max="1"
      step="0.005"
      :value="starsSliderValue"
      :aria-label="t('StarsReactionTitle')"
      data-testid="star-reaction-slider"
      @input="handleSliderInput"
    )
  .popup-stars-title {{ t('StarsReactionTitle') }}
  .popup-stars-subtitle {{ t('StarsReactionText', [props.popupProps.peerTitle || '']) }}
  .popup-star-reaction-senders
    .popup-star-reaction-senders-delimiter
      .popup-star-reaction-senders-line
      span.popup-star-reaction-senders-text {{ t('StarsReactionTopSenders') }}
      .popup-star-reaction-senders-line
    .popup-star-reaction-senders-list
      button.popup-star-reaction-senders-item(
        v-for="sender in topSendersWithMe"
        :key="sender.key"
        type="button"
        :class="{'is-clickable': !sender.anonymous}"
        @click="openSender(sender)"
      )
        .popup-star-reaction-senders-avatar-wrap
          .popup-star-reaction-senders-item-anonymous(v-if="sender.anonymous")
            img(:src="'assets/img/anon_paid_reaction.png'" alt="Anonymous")
          SessionAvatar(
            v-else=""
            :middleware="props.controller.middleware"
            :peer-id="sender.peerId"
            :size="60"
          )
          .popup-star-reaction-senders-amount
            span.tgico(aria-hidden="true") {{ starIcon }}
            | {{ sender.count }}
        .peer-title {{ sender.anonymous ? t('AuthorHiddenShort') : (senderTitles[sender.peerId] || String(sender.peerId)) }}
  .popup-star-reaction-checkbox
    label.star-reaction-checkbox-row
      input(
        type="checkbox"
        :checked="showInTopSenders"
        data-testid="star-reaction-show-top"
        @change="handleShowInTopChange"
      )
      span {{ t('StarsReactionShowMeInTopSenders') }}
footer.popup-footer.abitlarger
  button.btn-primary.btn-color-primary(
    type="button"
    data-testid="star-reaction-send"
    @click="handleSend"
  )
    span.tgico(aria-hidden="true") {{ starIcon }}
    span {{ t('PaidReaction.Send', [starsCount]) }}
</template>

<style scoped>
.star-reaction-slider-wrap {
  display: grid;
  gap: var(--ds-space-2, var(--ds-space-2));
  justify-items: center;
  padding: var(--ds-space-3, var(--ds-space-3)) var(--ds-space-2, var(--ds-space-2));
}

.star-reaction-range {
  width: 100%;
  accent-color: var(--primary-color);
}

.popup-star-reaction-senders-item {
  border: 0;
  background: transparent;
  color: inherit;
}

.star-reaction-checkbox-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3, var(--ds-space-3));
  padding: var(--ds-space-2, var(--ds-space-2));
  cursor: pointer;
}

.star-reaction-checkbox-row input {
  width: var(--ds-space-4-5);
  height: var(--ds-space-4-5);
  accent-color: var(--primary-color);
}
</style>
