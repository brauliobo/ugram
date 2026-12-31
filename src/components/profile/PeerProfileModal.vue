<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import EditModalCloseButton from './EditModalCloseButton.vue';
import PeerProfile from './PeerProfile.vue';
import backend from '@backend';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  avatarControllerFactory: {type: Function, required: false},
  canEdit: {type: Boolean, default: undefined},
  onEdit: {type: Function, required: false},
  onClose: {type: Function, required: true}
});

const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const snapshot = ref(props.controller.getSnapshot());
const languageVersion = ref(0);
let unsubscribe;
let unsubscribeLanguage;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const isUnavailable = computed(() => !!(snapshot.value.isDeleted || snapshot.value.unavailable));

const modalTitleKey = computed(() => {
  const current = snapshot.value;
  if(current.isTopic) return 'Profile.Info.Topic';
  if(current.bot) return 'Profile.Info.Bot';
  if(current.chatManagement?.isBroadcast || (backend.model.peer.isChannel(current.peer) && !backend.model.peer.isForbidden(current.peer) && backend.model.peer.hasBroadcastFlag(current.peer))) {
    return 'Profile.Info.Channel';
  }
  if(backend.model.peer.isUser(current.peer) || current.peerId?.isUser?.()) {
    return 'Profile.Info.User';
  }
  return 'Profile.Info.Group';
});

const modalTitle = computed(() => t(modalTitleKey.value));

const isEditable = computed(() => {
  if(typeof props.canEdit === 'boolean') return props.canEdit;
  if(isUnavailable.value || snapshot.value.error) return false;
  return Boolean(snapshot.value.capabilities?.manage || snapshot.value.capabilities?.editContact);
});

function onEditClick() {
  if(typeof props.onEdit === 'function') {
    props.onEdit(snapshot.value);
    return;
  }
  const action = snapshot.value.capabilities?.manage ? 'manage' : 'edit';
  void props.controller.runAction(action);
}

function onKeydown(event) {
  if(event.key === 'Escape' && !event.defaultPrevented && !event.target?.closest?.('.profile-more-menu')) {
    event.preventDefault();
    event.stopPropagation();
    props.onClose();
  }
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  unsubscribeLanguage = i18n.subscribe(() => languageVersion.value++, lifecycle);
});

onBeforeUnmount(() => {
  unsubscribeLanguage?.();
  unsubscribe?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.edit-modal-backdrop.peer-profile-modal-backdrop(
  data-testid="peer-profile-modal"
  role="dialog"
  aria-modal="true"
  :aria-label="modalTitle"
  @click.self="onClose()"
  @keydown="onKeydown"
)
  .edit-modal-card.peer-profile-modal-card
    .peer-profile-modal-floating-actions
      Button.edit-modal-close.peer-profile-modal-edit(
        v-if="isEditable"
        variant="subtle"
        size="sm"
        icon="edit"
        icon-size="lg"
        icon-only
        :aria-label="t('Edit')"
        test-id="peer-profile-modal-edit"
        @click="onEditClick()"
      )
      EditModalCloseButton(
        :label="t('Close')"
        test-id="peer-profile-modal-close"
        @click="onClose()"
      )
    .edit-modal-body.peer-profile-modal-body(data-testid="peer-profile-modal-body")
      PeerProfile(
        :avatar-controller-factory="avatarControllerFactory"
        :controller="controller"
        :in-modal="true"
        :middleware="middleware"
      )
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
@use './editPeerModal';

.peer-profile-modal-backdrop {
  align-items: flex-start;
  padding-top: min(8vh, var(--ds-space-16));
  padding-bottom: min(6vh, var(--ds-space-12));
}

.peer-profile-modal-card {
  position: relative;
  width: min(92vw, var(--ds-size-420));
  max-width: var(--ds-size-420);
  max-height: min(86vh, calc(var(--ds-size-720) + var(--ds-space-10)));
}

.peer-profile-modal-floating-actions {
  position: absolute;
  top: max(var(--ds-space-3), env(safe-area-inset-top, var(--ds-space-0)));
  inset-inline: var(--ds-space-3);
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--ds-space-1);
  pointer-events: none;

  :deep(.edit-modal-close) {
    pointer-events: auto;
    background: color-mix(in srgb, var(--surface-color) var(--ds-pct-75), transparent);
    backdrop-filter: blur(var(--ds-blur-sm));
  }
}

.peer-profile-modal-body {
  background: var(--background-color);
  scroll-behavior: smooth;
  scrollbar-gutter: stable both-edges;
}

@media (max-width: bp.$mobile-max) {
  .peer-profile-modal-backdrop {
    align-items: stretch;
    padding: 0;
  }

  .peer-profile-modal-card {
    width: 100%;
    max-width: 100%;
    max-height: 100%;
  }

  .peer-profile-modal-floating-actions {
    justify-content: space-between;
  }

  .peer-profile-modal-edit {
    order: 2;
  }
}
</style>
