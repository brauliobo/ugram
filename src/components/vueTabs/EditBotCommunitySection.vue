<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createEditBotCommunityController} from '@components/vueTabs/editBotModel';

const props = defineProps({
  actions: {type: Object, required: true},
  data: {type: Object, required: true},
  managers: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true}
});
const i18n = createI18nAdapter();
const snapshot = ref({communities: [], loading: false, removing: false});
const controller = createEditBotCommunityController({
  data: props.data,
  managers: props.managers,
  confirm: props.actions.confirm,
  notify: props.actions.notify,
  onError: (error) => {
    console.error('edit bot community error', error);
    props.actions.notify('Error.AnError');
  }
});
const linkedCommunity = computed(() => snapshot.value.communities.find((community) => {
  return community.id.toChatId() === snapshot.value.linkedCommunityId;
}));
let unsubscribe;

onMounted(() => {
  unsubscribe = controller.subscribe((next) => snapshot.value = next);
  void controller.load();
});
onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
});
</script>

<template lang="pug">
section.sidebar-left-section-container.edit-bot-community(
  v-if="!snapshot.linkedCommunityId || linkedCommunity"
  data-testid="edit-bot-community"
  :aria-busy="snapshot.loading || snapshot.removing"
)
  .sidebar-left-section
    .sidebar-left-section-content
      Row(
        v-if="!snapshot.linkedCommunityId"
        clickable
        icon="adduser"
        :title="i18n.t('Community.AddBot')"
        test-id="edit-bot-community-add"
        @click="actions.openAddCommunity(data.peerId)"
      )
      CommunityPeerRow(
        v-else-if="linkedCommunity"
        :peer-id="linkedCommunity.id.toPeerId(true)"
        :middleware="middleware"
        data-testid="edit-bot-community-open"
        @activate="actions.openCommunity(snapshot.linkedCommunityId)"
      )
      button.btn-primary.btn-transparent.danger(
        v-if="snapshot.linkedCommunityId"
        type="button"
        :disabled="snapshot.removing"
        data-testid="edit-bot-community-remove"
        @click="controller.remove()"
      )
        Icon(name="delete" size="lg" danger)
        | {{ i18n.t('Community.RemoveBot') }}
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="!snapshot.linkedCommunityId") {{ i18n.t('Community.BotDescription') }}
</template>
