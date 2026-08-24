<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {ChatInviteLinksPayload, ChatInviteLinksManagers, ChatInviteLinksNavigation, ChatInviteLinksTabBridge, ChatInviteLinkActions, ChatInviteRow, ChatInviteLinksSnapshot} from '@components/vueTabs/inviteLinksModel';
import {createChatInviteLinksController} from '@components/vueTabs/inviteLinksModel';

const props = defineProps<{
  tab: ChatInviteLinksTabBridge,
  payload: ChatInviteLinksPayload,
  managers?: ChatInviteLinksManagers,
  navigation?: ChatInviteLinksNavigation,
  actions?: ChatInviteLinkActions
}>();

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers: ChatInviteLinksManagers = props.managers || {
  appChatsManager: managerAccess!.get('appChatsManager'),
  appProfileManager: managerAccess!.get('appProfileManager'),
  appChatInvitesManager: managerAccess!.get('appChatInvitesManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref<ChatInviteLinksSnapshot>({
  isLoading: false,
  isSaving: false,
  filter: '',
  active: [],
  revoked: [],
  admins: []
});
const filter = ref('');

function t(key: LangPackKey, args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const controller = createChatInviteLinksController({
  payload: props.payload,
  managers,
  onUpdate: async(invite) => {
    await props.actions?.editLink?.(invite);
  }
});

const activeRows = computed(() => controller.getVisibleRows(snapshot.value.active));
const revokedRows = computed(() => controller.getVisibleRows(snapshot.value.revoked));
function updateFilter() {
  controller.setFilter(filter.value);
}

function rowStatus(row: ChatInviteRow) {
  if(row.revoked) return t('ExportedInvitation.Status.Revoked');
  if(row.expired) return t('ExportedInvitation.Status.Expired');
  if(row.remaining !== undefined) return `${row.joined}/${row.invite.usage_limit}`;
  return row.joined ? t('InviteLink.JoinedNew', [row.joined]) : t('Chat.VoiceChat.JoinLink.Participants_ZeroValueHolder');
}

function openInvite(invite: ChatInviteRow['invite']) {
  void props.navigation?.openInvite(invite);
}

function createInvite() {
  void props.navigation?.createInvite?.();
}

function editInvite(invite: ChatInviteRow['invite']) {
  if(props.actions?.editLink) {
    void props.actions.editLink(invite);
    return;
  }
  void props.navigation?.openEditor?.(invite);
}

function revokeInvite(invite: ChatInviteRow['invite']) {
  if(props.actions?.revokeLink) {
    void props.actions.revokeLink(invite);
    return;
  }
  void controller.revokeInvite(invite);
}

function deleteInvite(invite: ChatInviteRow['invite']) {
  if(props.actions?.deleteLink) {
    void props.actions.deleteLink(invite);
    return;
  }
  void controller.deleteInvite(invite);
}

function deleteAllRevoked() {
  void controller.deleteAllRevoked();
}

let unsubscribe: (() => void) | undefined;

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('chat-folders-container', 'chat-discussion-container', 'chat-invite-links-container');
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  void controller.load();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
  props.tab.container.classList.remove('chat-folders-container', 'chat-discussion-container', 'chat-invite-links-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-invite-links-tab(data-testid="chat-invite-links-tab" :data-ready="!snapshot.isLoading")
  .input-wrapper.chat-invite-links-filter
    .input-field
      input.input-field-input(
        type="search"
        data-testid="chat-invite-links-filter"
        :placeholder="t('SearchPlaceholder')"
        v-model="filter"
        @input="updateFilter"
      )
  .sidebar-left-section-container(v-if="snapshot.primaryInvite")
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding(type="button" data-testid="chat-invite-links-primary" @click="openInvite(snapshot.primaryInvite)")
          .row-title-row.row-row
            .row-title {{ snapshot.primaryInvite.title || snapshot.primaryInvite.link }}
            .row-subtitle {{ snapshot.primaryInvite.link }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.primary(type="button" data-testid="chat-invite-links-create" @click="createInvite")
          span.tgico.plus
          | {{ t('CreateNewLink') }}
  .sidebar-left-section-container(data-testid="chat-invite-links-active")
    .sidebar-left-section-name.sidebar-left-section-content {{ t('InviteLinks.Additional') }}
    .sidebar-left-section-content
      .chat-invite-link-row.row.row-with-padding.row-clickable.hover-effect(
        v-for="row in activeRows"
        :key="row.invite.link"
        :data-testid="`chat-invite-link-row-${row.invite.link}`"
        @click="openInvite(row.invite)"
      )
        .row-title-row.row-row
          .row-title {{ row.title }}
          .row-subtitle {{ rowStatus(row) }}
        .chat-invite-link-actions
          button.btn-transparent.btn-control-small.primary(type="button" data-testid="chat-invite-link-edit" @click.stop="editInvite(row.invite)") {{ t('InviteLinks.Edit') }}
          button.btn-transparent.btn-control-small.danger(type="button" data-testid="chat-invite-link-revoke" @click.stop="revokeInvite(row.invite)") {{ t('RevokeLink') }}
      .chat-invite-links-empty(v-if="!activeRows.length") {{ t('SearchEmptyViewTitle') }}
  .sidebar-left-section-container(data-testid="chat-invite-links-revoked")
    .sidebar-left-section-name.sidebar-left-section-content {{ t('RevokedLinks') }}
    .sidebar-left-section-content
      button.btn-primary.btn-transparent.danger(type="button" data-testid="chat-invite-links-delete-all" :disabled="!revokedRows.length" @click="deleteAllRevoked") {{ t('DeleteAllRevokedLinks') }}
      .chat-invite-link-row.row.row-with-padding(
        v-for="row in revokedRows"
        :key="row.invite.link"
        :data-testid="`chat-invite-link-revoked-${row.invite.link}`"
      )
        .row-title-row.row-row
          .row-title {{ row.title }}
          .row-subtitle {{ rowStatus(row) }}
        button.btn-transparent.btn-control-small.danger(type="button" data-testid="chat-invite-link-delete" @click="deleteInvite(row.invite)") {{ t('DeleteLink') }}
  .sidebar-left-section-container(v-if="snapshot.admins.length")
    .sidebar-left-section-name.sidebar-left-section-content {{ t('LinksCreatedByOtherAdmins') }}
    .sidebar-left-section-content
      button.row.row-clickable.hover-effect.row-with-padding(
        v-for="admin in snapshot.admins"
        :key="admin.id"
        type="button"
        :data-testid="`chat-invite-links-admin-${admin.id}`"
        @click="props.navigation?.openAdmin?.(admin.id)"
      )
        .row-title-row.row-row
          .row-title {{ admin.id }}
          .row-subtitle {{ t('InviteLinkCount', [admin.invitesCount]) }}
  .chat-invite-links-loading(v-if="snapshot.isLoading" data-testid="chat-invite-links-loading") {{ t('Loading') }}
</template>
