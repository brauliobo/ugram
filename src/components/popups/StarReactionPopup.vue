<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import ChatSendAs from '@components/chat/sendAs';
import createIcon from '@components/icon';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {easeOutCircApply} from '@helpers/easing/easeOutCirc';
import {openPeerProfile} from '@components/chat/userProfileRouting';
import {limitsSource} from '@stores/sessionConfig';
import useStars from '@stores/stars';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Range from '@/vue/common/inputs/Range.vue';
import backend from '@backend';
import {PaidReactionPrivacyKind, ReactionKind} from '@backend/model';
import {NULL_PEER_ID, SEND_PAID_REACTION_ANONYMOUS_PEER_ID} from '@backend/constants';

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

const limitsSnapshot = useObservableSnapshot(limitsSource);
const maximumStars = computed(() => limitsSnapshot.value.paidReactionStars);
const message = computed(() => props.popupProps.message || {});
const defaultSendAs = computed(() => props.popupProps.defaultSendAs);

const baseTopSenders = computed(() => backend.model.reaction.topReactors(message.value?.reactions).slice());
const myReactor = computed(() => baseTopSenders.value.find((sender) => backend.model.reaction.isMy(sender)));
const defaultSendAsPeerId = computed(() => (
  myReactor.value ? (backend.model.reaction.peerId(myReactor.value) ?? NULL_PEER_ID) : backend.session.peekMyId()
));

function resolveInitialSendAsPeerId() {
  const privacy = defaultSendAs.value;
  const kind = backend.model.reaction.paidPrivacyKind(privacy);
  if(!privacy || kind === PaidReactionPrivacyKind.DEFAULT) return backend.session.peekMyId();
  if(kind === PaidReactionPrivacyKind.ANONYMOUS) return SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
  return backend.model.peer.peerId(privacy.peer);
}

const sendAsPeerId = ref(resolveInitialSendAsPeerId());
const showInTopSenders = ref(
  myReactor.value ?
    !backend.model.reaction.isAnonymous(myReactor.value) :
    backend.model.reaction.paidPrivacyKind(defaultSendAs.value) !== PaidReactionPrivacyKind.ANONYMOUS
);

const starsCount = computed(() => {
  const v = easeOutCircApply(1 - starsSliderValue.value, 1);
  return Math.max(1, Math.round((1 - v) * maximumStars.value));
});

const topSendersWithMe = computed(() => {
  const existing = myReactor.value;
  const list = baseTopSenders.value
    .filter((sender) => !backend.model.reaction.isMy(sender))
    .map((sender) => ({
      peerId: backend.model.reaction.peerId(sender),
      anonymous: backend.model.reaction.isAnonymous(sender),
      count: sender.count
    }));
  const currentSendAs = sendAsPeerId.value;
  const anonymous = currentSendAs === SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
  list.push({
    peerId: anonymous ? undefined : currentSendAs,
    anonymous,
    count: (existing?.count || 0) + starsCount.value
  });
  return list
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((sender, index) => ({
      key: sender.anonymous ? `anon-${index}` : `${sender.peerId}-${index}`,
      peerId: sender.peerId,
      anonymous: sender.anonymous,
      count: sender.count
    }));
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function handleSliderInput(value) {
  const next = Number(value);
  if(!Number.isNaN(next)) {
    starsSliderValue.value = next;
  }
}

function handleShowInTopChange(checked) {
  showInTopSenders.value = !!checked;
  const resolvedPeer = sendAs?.getSendAsPeerId?.() ?? defaultSendAsPeerId.value;
  sendAsPeerId.value = showInTopSenders.value ? resolvedPeer : SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
}

function openSender(sender) {
  if(sender.anonymous || !sender.peerId) return;
  props.controller.hide();
  openPeerProfile(sender.peerId);
}

function handleSend() {
  props.popupProps.chat?.sendReaction({
    sendAsPeerId: sendAsPeerId.value,
    message: message.value,
    reaction: backend.model.input.reaction({kind: ReactionKind.PAID}),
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
    backend.reactions.setPaidPrivacy({
      peerId: message.value.peerId,
      messageId: backend.model.message.id(message.value),
      sendAsPeerId: nextPeerId
    });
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
      menuContainer: sendAsContainerRef.value,
      onReady: (el) => {
        sendAsContainerRef.value?.replaceChildren(el, createIcon('down'));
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
  Button.popup-close(variant="subtle" size="md" icon="close" icon-only :aria-label="t('Close')" @click="props.controller.requestClose()")
  .popup-stars-send-as(ref="sendAsContainerRef")
  .stars-balance
    .stars-balance-title {{ t('StarsBalance') }}
    .stars-balance-subtitle
      Icon.stars-star-icon(name="star")
      | {{ balance }}
.popup-body(data-testid="star-reaction-popup-content")
  .star-reaction-slider-wrap
    .popup-stars-slider-hint(data-testid="star-reaction-count")
      Icon.stars-star-icon(name="star")
      strong {{ starsCount }}
    Range.star-reaction-range(
      :min="0"
      :max="1"
      :step="0.005"
      :model-value="starsSliderValue"
      :aria-label="t('StarsReactionTitle')"
      input-test-id="star-reaction-slider"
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
      Button.popup-star-reaction-senders-item(
        v-for="sender in topSendersWithMe"
        :key="sender.key"
        variant="subtle"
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
            Icon(name="star")
            | {{ sender.count }}
        .peer-title {{ sender.anonymous ? t('AuthorHiddenShort') : (senderTitles[sender.peerId] || String(sender.peerId)) }}
  .popup-star-reaction-checkbox
    Checkbox.star-reaction-checkbox-row(
      :checked="showInTopSenders"
      input-test-id="star-reaction-show-top"
      :label="t('StarsReactionShowMeInTopSenders')"
      @change="handleShowInTopChange"
    )
footer.popup-footer.abitlarger
  Button(
    variant="primary"
    size="lg"
    full-width
    icon="star"
    test-id="star-reaction-send"
    @click="handleSend"
  ) {{ t('PaidReaction.Send', [starsCount]) }}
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

.popup-star-reaction-senders-item :deep(.ds-button__label) {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.star-reaction-checkbox-row {
  padding: var(--ds-space-2, var(--ds-space-2));
}
</style>
