<script setup>
import {nextTick, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import PeerProfileAvatar from '@components/profile/PeerProfileAvatar.vue';
import {createEditContactModalController} from '@components/profile/editContactModalController';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import Switch from '@/vue/common/inputs/Switch.vue';

const props = defineProps({
  peerId: {type: Number, required: true},
  controller: {type: Object, required: false},
  managers: {type: Object, required: false},
  actions: {type: Object, required: false},
  avatarControllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  middleware: {type: [Function, Object], required: true},
  onClose: {type: Function, required: true}
});

const ownsController = !props.controller;
const controller = props.controller || createEditContactModalController({
  peerId: props.peerId,
  managers: props.managers,
  actions: props.actions,
  eventSource: props.eventSource,
  onClose: props.onClose
});

const snapshot = shallowRef(controller.getSnapshot());
const firstNameInput = shallowRef();
let unsubscribe;

function t(key, args) {
  void snapshot.value.languageVersion;
  return controller.t(key, args);
}

async function focusFirstName() {
  await nextTick();
  firstNameInput.value?.focus();
}

function onRetry() {
  void controller.initialize(focusFirstName);
}

function onSave() {
  void controller.save(focusFirstName);
}

function onKeydown(event) {
  controller.handleKeydown(event, focusFirstName);
}

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  void controller.start(focusFirstName);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  if(ownsController) {
    controller.dispose();
  }
});
</script>

<template lang="pug">
.edit-modal-backdrop(
  data-testid="edit-contact-modal"
  role="dialog"
  aria-modal="true"
  :aria-label="snapshot.modalTitle"
  @click.self="controller.close()"
  @keydown="onKeydown"
)
  .edit-modal-card(:data-ready="snapshot.ready ? 'true' : 'false'" :aria-busy="snapshot.ariaBusy")
    header.edit-modal-header
      h2.edit-modal-title(data-testid="edit-contact-modal-title") {{ snapshot.modalTitle }}
      Button.edit-modal-close(
        variant="subtle"
        size="sm"
        icon-only
        :aria-label="t('Close')"
        test-id="edit-contact-modal-close"
        @click="controller.close()"
      )
        Icon.edit-modal-close-icon-desktop(name="close" size="lg")
        Icon.edit-modal-close-icon-mobile(name="left" size="lg")

    .edit-modal-body
      .edit-modal-status(v-if="snapshot.isLoading" role="status" data-testid="edit-contact-loading") {{ t('Loading') }}
      .edit-modal-status(v-else-if="snapshot.loadError" role="alert" data-testid="edit-contact-error")
        p {{ t('Error.AnError') }}
        Button.edit-modal-btn(variant="ghost" size="sm" test-id="edit-contact-retry" @click="onRetry") {{ t('Retry') }}
      template(v-else-if="snapshot.data")
        section.edit-modal-section.edit-modal-section--padded
          .edit-contact-cover(data-testid="edit-contact-cover")
            PeerProfileAvatar(
              :controller-factory="avatarControllerFactory"
              :middleware="middleware"
              :peer-id="snapshot.peerId"
              :size="64"
            )
            .edit-contact-cover-meta
              .edit-contact-cover-name(data-testid="edit-contact-cover-name") {{ snapshot.profileName }}
              .edit-contact-cover-phone(data-testid="edit-contact-cover-phone") {{ snapshot.phoneTitle }}

          .edit-contact-fields
            TextField(
              ref="firstNameInput"
              variant="underline"
              input-id="edit-contact-modal-first-name"
              input-test-id="edit-contact-first-name"
              :label="t('FirstName')"
              :maxlength="70"
              required
              :class="{'is-invalid': snapshot.firstNameInvalid}"
              :model-value="snapshot.firstName"
              @update:model-value="controller.setFirstName($event)"
            )
            TextField(
              variant="underline"
              input-id="edit-contact-modal-last-name"
              input-test-id="edit-contact-last-name"
              :label="t('LastName')"
              :maxlength="70"
              :model-value="snapshot.lastName"
              @update:model-value="controller.setLastName($event)"
            )

        .edit-modal-divider

        section.edit-modal-section.edit-modal-section--padded
          Textarea(
            variant="underline"
            input-id="edit-contact-modal-note"
            input-test-id="edit-contact-note"
            :rows="2"
            :maxlength="128"
            :label="t('ContactNoteRow')"
            :show-counter="true"
            :model-value="snapshot.noteText"
            @update:model-value="controller.setNoteText($event)"
          )
          p.edit-contact-note-caption {{ t('ContactNoteRowDesc') }}

        template(v-if="!snapshot.isNew")
          .edit-modal-divider
          section.edit-modal-section
            .edit-modal-row.edit-modal-row--static(data-testid="edit-contact-notifications")
              Icon.edit-modal-row-icon(:name="snapshot.notificationsEnabled ? 'unmute' : 'mute'" size="lg")
              span.edit-modal-row-label {{ t('Notifications') }}
              Switch(
                :checked="snapshot.notificationsEnabled"
                :aria-label="t('Notifications')"
                test-id="edit-contact-notifications-switch"
                @change="controller.toggleNotifications($event)"
              )
            Button.edit-modal-row(
              v-if="snapshot.showSuggestBirthday"
              variant="subtle"
              size="md"
              full-width
              test-id="edit-contact-birthday"
              @click="controller.suggestBirthday()"
            )
              Icon.edit-modal-row-icon(name="gift" size="lg")
              span.edit-modal-row-label {{ t('SuggestBirthdayRow') }}
            Button.edit-modal-row(
              variant="subtle"
              size="md"
              full-width
              test-id="edit-contact-set-photo"
              :disabled="snapshot.isPhotoBusy"
              @click="controller.pickPhoto(false)"
            )
              Icon.edit-modal-row-icon(name="cameraadd" size="lg")
              span.edit-modal-row-label {{ snapshot.setPhotoLabel }}
            Button.edit-modal-row(
              variant="subtle"
              size="md"
              full-width
              test-id="edit-contact-suggest-photo"
              :disabled="snapshot.isPhotoBusy"
              @click="controller.pickPhoto(true)"
            )
              Icon.edit-modal-row-icon(name="edit" size="lg")
              span.edit-modal-row-label {{ snapshot.suggestPhotoLabel }}
            Button.edit-modal-row.edit-modal-row--danger(
              v-if="snapshot.hasPersonalPhoto"
              variant="danger"
              size="md"
              full-width
              test-id="edit-contact-reset-photo"
              :disabled="snapshot.isPhotoBusy"
              @click="controller.resetPhoto()"
            )
              Icon.edit-modal-row-icon(name="delete" size="lg")
              span.edit-modal-row-label {{ t('UserInfo.RemovePersonalPhoto') }}
            p.edit-modal-caption {{ t('UserInfo.CustomPhotoHelp') }}

          .edit-modal-divider
          section.edit-modal-section
            Button.edit-modal-row.edit-modal-row--danger(
              variant="danger"
              size="md"
              full-width
              test-id="edit-contact-delete"
              :disabled="snapshot.isSaving"
              @click="controller.deleteContact()"
            )
              Icon.edit-modal-row-icon(name="delete" size="lg")
              span.edit-modal-row-label {{ t('PeerInfo.DeleteContact') }}

        template(v-if="snapshot.showSharePhone")
          .edit-modal-divider
          section.edit-modal-section(data-testid="edit-contact-share-phone-section")
            .edit-modal-row.edit-modal-row--static(data-testid="edit-contact-share-phone")
              Icon.edit-modal-row-icon(name="phone" size="lg")
              span.edit-modal-row-label {{ t('NewContact.Exception.ShareMyPhoneNumber') }}
              Switch(
                :checked="snapshot.sharePhone"
                :aria-label="t('NewContact.Exception.ShareMyPhoneNumber')"
                test-id="edit-contact-share-phone-switch"
                @change="controller.setSharePhone($event)"
              )
            p.edit-modal-caption {{ snapshot.sharePhoneCaption }}

    footer.edit-modal-footer
      Button.edit-modal-btn.edit-modal-btn--secondary(
        variant="subtle"
        size="sm"
        test-id="edit-contact-cancel"
        @click="controller.close()"
      ) {{ t('Cancel') }}
      Button.edit-modal-btn(
        variant="ghost"
        size="sm"
        :disabled="snapshot.saveDisabled"
        test-id="edit-contact-save"
        @click="onSave"
      ) {{ snapshot.saveLabel }}
</template>

<style scoped lang="scss">
@use './editPeerModal';

.edit-contact-cover {
  display: flex;
  align-items: center;
  gap: var(--ds-space-4);
  margin-bottom: var(--ds-space-3);
}

.edit-contact-cover-meta {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
  flex: 1 1 auto;
}

.edit-contact-cover-name {
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-heading);
  font-weight: var(--ds-weight-semibold);
  color: var(--primary-text-color);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edit-contact-cover-phone {
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  color: var(--secondary-text-color);
}

.edit-contact-fields {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}

.edit-contact-note-caption {
  margin: var(--ds-space-1-5) 0 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-snug);
}

.edit-modal-row :deep(.ds-button__label) {
  display: flex;
  align-items: center;
  gap: var(--ds-space-4);
  width: 100%;
  min-width: 0;
}
</style>
