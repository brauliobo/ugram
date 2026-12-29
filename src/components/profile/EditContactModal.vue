<script setup>
import {nextTick, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import PeerProfileAvatar from '@components/profile/PeerProfileAvatar.vue';
import {createEditContactModalController} from '@components/profile/editContactModalController';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';
import DsSwitch from '@/vue/common/DsSwitch.vue';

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
      button.edit-modal-close(
        type="button"
        :aria-label="t('Close')"
        data-testid="edit-contact-modal-close"
        @click="controller.close()"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('close') }}

    .edit-modal-body
      .edit-modal-status(v-if="snapshot.isLoading" role="status" data-testid="edit-contact-loading") {{ t('Loading') }}
      .edit-modal-status(v-else-if="snapshot.loadError" role="alert" data-testid="edit-contact-error")
        p {{ t('Error.AnError') }}
        button.edit-modal-btn(type="button" data-testid="edit-contact-retry" @click="onRetry") {{ t('Retry') }}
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
            .edit-modal-field(:class="{'is-invalid': snapshot.firstNameInvalid}")
              label.edit-modal-field-label(for="edit-contact-modal-first-name") {{ t('FirstName') }}
              input#edit-contact-modal-first-name.edit-modal-input(
                ref="firstNameInput"
                type="text"
                maxlength="70"
                required
                autocomplete="off"
                data-testid="edit-contact-first-name"
                :aria-invalid="!snapshot.validation.valid"
                :value="snapshot.firstName"
                @input="controller.setFirstName($event.target.value)"
              )
            .edit-modal-field
              label.edit-modal-field-label(for="edit-contact-modal-last-name") {{ t('LastName') }}
              input#edit-contact-modal-last-name.edit-modal-input(
                type="text"
                maxlength="70"
                autocomplete="off"
                data-testid="edit-contact-last-name"
                :value="snapshot.lastName"
                @input="controller.setLastName($event.target.value)"
              )

        .edit-modal-divider

        section.edit-modal-section.edit-modal-section--padded
          StandardTextarea(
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
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent(snapshot.notificationsEnabled ? 'unmute' : 'mute') }}
              span.edit-modal-row-label {{ t('Notifications') }}
              DsSwitch(
                :checked="snapshot.notificationsEnabled"
                :aria-label="t('Notifications')"
                test-id="edit-contact-notifications-switch"
                @change="controller.toggleNotifications($event)"
              )
            button.edit-modal-row(
              v-if="snapshot.showSuggestBirthday"
              type="button"
              data-testid="edit-contact-birthday"
              @click="controller.suggestBirthday()"
            )
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('gift') }}
              span.edit-modal-row-label {{ t('SuggestBirthdayRow') }}
            button.edit-modal-row(
              type="button"
              data-testid="edit-contact-set-photo"
              :disabled="snapshot.isPhotoBusy"
              @click="controller.pickPhoto(false)"
            )
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('cameraadd') }}
              span.edit-modal-row-label {{ snapshot.setPhotoLabel }}
            button.edit-modal-row(
              type="button"
              data-testid="edit-contact-suggest-photo"
              :disabled="snapshot.isPhotoBusy"
              @click="controller.pickPhoto(true)"
            )
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('edit') }}
              span.edit-modal-row-label {{ snapshot.suggestPhotoLabel }}
            button.edit-modal-row.edit-modal-row--danger(
              v-if="snapshot.hasPersonalPhoto"
              type="button"
              data-testid="edit-contact-reset-photo"
              :disabled="snapshot.isPhotoBusy"
              @click="controller.resetPhoto()"
            )
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('delete') }}
              span.edit-modal-row-label {{ t('UserInfo.RemovePersonalPhoto') }}
            p.edit-modal-caption {{ t('UserInfo.CustomPhotoHelp') }}

          .edit-modal-divider
          section.edit-modal-section
            button.edit-modal-row.edit-modal-row--danger(
              type="button"
              data-testid="edit-contact-delete"
              :disabled="snapshot.isSaving"
              @click="controller.deleteContact()"
            )
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('delete') }}
              span.edit-modal-row-label {{ t('PeerInfo.DeleteContact') }}

        template(v-if="snapshot.showSharePhone")
          .edit-modal-divider
          section.edit-modal-section(data-testid="edit-contact-share-phone-section")
            .edit-modal-row.edit-modal-row--static(data-testid="edit-contact-share-phone")
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('phone') }}
              span.edit-modal-row-label {{ t('NewContact.Exception.ShareMyPhoneNumber') }}
              DsSwitch(
                :checked="snapshot.sharePhone"
                :aria-label="t('NewContact.Exception.ShareMyPhoneNumber')"
                test-id="edit-contact-share-phone-switch"
                @change="controller.setSharePhone($event)"
              )
            p.edit-modal-caption {{ snapshot.sharePhoneCaption }}

    footer.edit-modal-footer
      button.edit-modal-btn.edit-modal-btn--secondary(
        type="button"
        data-testid="edit-contact-cancel"
        @click="controller.close()"
      ) {{ t('Cancel') }}
      button.edit-modal-btn(
        type="button"
        :disabled="snapshot.saveDisabled"
        data-testid="edit-contact-save"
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
</style>
