<script setup vapor>import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {createChatAdministratorsController} from '@components/vueTabs/chatAdministratorsModel';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {i18n} from '@lib/langPack';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    sourceFactories: {type: Object, required: false},
    onError: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
    canAddAdmins: false,
    antiSpamChecked: false,
    antiSpamDisabled: false,
    isLoading: true,
    isReady: false
});
const controller = createChatAdministratorsController({
    tab: props.tab,
    payload: props.payload,
    sourceFactories: props.sourceFactories,
    getSubtitleForElement: async(peerId) => {
        const participant = controller.getParticipant(peerId);
        if(!participant)
            return;
        if(participant._ === 'channelParticipantCreator' ||
            participant._ === 'chatParticipantCreator') {
            return i18n('ChannelCreator');
        }
        let promotedBy;
        if(participant._ === 'channelParticipantAdmin') {
            promotedBy = participant.promoted_by;
        }
        else if(participant._ === 'chatParticipantAdmin') {
            promotedBy = participant.inviter_id;
        }
        else {
            return;
        }
        return i18n('EditAdminPromotedBy', [
            await wrapPeerTitle({peerId: promotedBy.toPeerId(false)})
        ]);
    },
    onError: (error) => {
        props.onError?.(error);
        if(!props.onError)
            console.error('chat administrators error', error);
    }
});
snapshot.value = controller.getSnapshot();
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const antiSpamTarget = computed(() => snapshot.value.selector?.scrollable.container);
function onAntiSpamChange(event) {
    void controller.toggleAntiSpam(event.target.checked);
}
onMounted(() => {
    const unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    lifecycle.onDispose(unsubscribe);
    void controller.start();
});
onBeforeUnmount(() => {
    controller.dispose();
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-administrators-tab(
  data-testid="chat-administrators-tab"
  :data-ready="snapshot.isReady"
)
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.is-visible(
      v-if="snapshot.canAddAdmins"
      type="button"
      data-testid="chat-administrators-add"
      data-icon="addmember_filled"
      :aria-label="t('EditAdminAddAdmins')"
      tabindex="0"
      @click="controller.openAddAdmin()"
    )
      span.tgico.tgico-addmember_filled {{ getIconContent('addmember_filled') }}
  Teleport(v-if="antiSpamTarget" :to="antiSpamTarget")
    .sidebar-left-section-container(data-testid="chat-administrators-antispam")
      .sidebar-left-section.no-delimiter
        .sidebar-left-section-content
          .row.row-with-padding.row-with-toggle.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('ChannelAntiSpam') }}
              label.checkbox-field.checkbox-field-toggle(
                data-testid="chat-administrators-antispam-control"
                :class="{'checkbox-disabled': snapshot.antiSpamDisabled}"
              )
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="snapshot.antiSpamChecked"
                  :disabled="snapshot.antiSpamDisabled"
                  data-testid="chat-administrators-antispam-toggle"
                  @change="onAntiSpamChange"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('ChannelAntiSpamInfo') }}
</template>
