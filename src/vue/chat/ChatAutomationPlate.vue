<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true}
});
const i18n = createI18nAdapter();
const root = ref();
const snapshot = ref(props.controller.getSnapshot());
const menuOpen = ref(false);
let unsubscribe;

const status = computed(() => {
  if(snapshot.value.paused)
    return 'ChatAutomation.BotPaused';
  return snapshot.value.canReply ? 'ChatAutomation.BotManagesChat' : 'ChatAutomation.BotHasAccess';
});
const canToggle = computed(() => snapshot.value.paused || snapshot.value.canReply);
const removeText = computed(() => canToggle.value ?
  'ChatAutomation.RemoveFromChat' :
  'ChatAutomation.RevokeFromChat');

function closeMenu() {
  menuOpen.value = false;
}
function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}
function manage() {
  closeMenu();
  props.controller.openManage();
}
function remove() {
  closeMenu();
  void props.controller.remove();
}
function onDocumentPointerDown(event) {
  if(!root.value?.contains(event.target))
    closeMenu();
}
function onDocumentKeydown(event) {
  if(event.key === 'Escape')
    closeMenu();
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
  document.addEventListener('pointerdown', onDocumentPointerDown, true);
  document.addEventListener('keydown', onDocumentKeydown);
});
onBeforeUnmount(() => {
  unsubscribe?.();
  document.removeEventListener('pointerdown', onDocumentPointerDown, true);
  document.removeEventListener('keydown', onDocumentKeydown);
});
</script>

<template lang="pug">
.pinned-container.pinned-automation(
  ref="root"
  data-testid="chat-automation-plate"
  :class="{hide: snapshot.hidden}"
  :aria-busy="snapshot.busy"
)
  .pinned-container-wrapper.pinned-automation-wrapper.person
    template(v-if="snapshot.botId")
      SessionAvatar.person-avatar(
        :peer-id="snapshot.botId.toPeerId(false)"
        :size="40"
        :middleware="middleware"
      )
      .content
        .top
          .user-title
            SessionPeerTitle(:peer-id="snapshot.botId.toPeerId(false)")
        .bottom
          .info {{ i18n.t(status) }}
      button.pinned-container-action-button.pinned-automation-action-button.text-overflow-no-wrap(
        v-if="canToggle"
        type="button"
        data-testid="chat-automation-toggle"
        :disabled="snapshot.busy"
        @click="controller.togglePaused()"
      ) {{ i18n.t(snapshot.paused ? 'ChatAutomation.Start' : 'ChatAutomation.Stop') }}
      .pinned-automation-menu
        button.btn-icon.more.btn-menu-toggle(
          type="button"
          data-testid="chat-automation-menu-button"
          :aria-label="i18n.t('ChatAutomation.ManageBot')"
          :aria-expanded="menuOpen"
          @click.stop="toggleMenu"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('more') }}
        .btn-menu.bottom-right.active(v-if="menuOpen" data-testid="chat-automation-menu")
          button.btn-menu-item.rp-overflow(
            v-if="snapshot.manageUrl"
            type="button"
            data-testid="chat-automation-manage"
            @click.stop="manage"
          )
            span.btn-menu-item-icon.tgico(aria-hidden="true") {{ getIconContent('settings') }}
            span.btn-menu-item-text {{ i18n.t('ChatAutomation.ManageBot') }}
          button.btn-menu-item.rp-overflow.danger(
            type="button"
            data-testid="chat-automation-remove-from-chat"
            :disabled="snapshot.busy"
            @click.stop="remove"
          )
            span.btn-menu-item-icon.tgico(aria-hidden="true") {{ getIconContent('delete') }}
            span.btn-menu-item-text {{ i18n.t(removeText) }}
</template>
