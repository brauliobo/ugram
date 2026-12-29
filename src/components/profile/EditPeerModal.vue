<script setup>
import {nextTick, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import PeerProfileAvatar from '@components/profile/PeerProfileAvatar.vue';
import PeerAppearancePicker from '@components/profile/PeerAppearancePicker.vue';
import {createEditPeerModalController} from '@components/profile/editPeerModalController';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';
import DsSwitch from '@/vue/common/DsSwitch.vue';

const props = defineProps({
  chatId: {type: Number, required: true},
  controller: {type: Object, required: false},
  managers: {type: Object, required: false},
  middleware: {type: [Function, Object], required: true},
  avatarControllerFactory: {type: Function, required: false},
  navigation: {type: Object, required: false},
  pickPhoto: {type: Function, required: false},
  openEmojiStatus: {type: Function, required: false},
  openTitleEmoji: {type: Function, required: false},
  notify: {type: Function, required: false},
  onDelete: {type: Function, required: false},
  onClose: {type: Function, required: true}
});

const ownsController = !props.controller;
const controller = props.controller || createEditPeerModalController({
  chatId: props.chatId,
  managers: props.managers,
  navigation: props.navigation,
  pickPhoto: props.pickPhoto,
  openEmojiStatus: props.openEmojiStatus,
  openTitleEmoji: props.openTitleEmoji,
  notify: props.notify,
  onDelete: props.onDelete,
  onClose: props.onClose
});

const snapshot = shallowRef(controller.getSnapshot());
const titleInput = shallowRef();
const titleEmojiButton = shallowRef();
let unsubscribe;

function t(key, args) {
  void snapshot.value.languageVersion;
  return controller.t(key, args);
}

async function focusTitle() {
  await nextTick();
  titleInput.value?.focus();
}

function openTitleEmoji() {
  void controller.openTitleEmoji(titleEmojiButton.value, titleInput.value);
}

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  void controller.load(focusTitle);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  if(ownsController) {
    controller.dispose();
  }
});
</script>

<template lang="pug">
.edit-modal-backdrop(data-testid="edit-peer-modal" role="dialog" aria-modal="true" :aria-label="snapshot.modalTitle" @click.self="controller.close()" @keydown="controller.handleKeydown($event, focusTitle)")
  .edit-modal-card(:data-ready="snapshot.status === 'ready' ? 'true' : 'false'")
    header.edit-modal-header
      h2.edit-modal-title(data-testid="edit-peer-modal-title") {{ snapshot.modalTitle }}
      button.edit-modal-close(type="button" :aria-label="t('Close')" data-testid="edit-peer-modal-close" @click="controller.close()")
        span.tgico(aria-hidden="true") {{ getIconContent('close') }}

    .edit-modal-body
      .edit-modal-status(v-if="snapshot.isLoading" data-testid="edit-peer-loading") {{ t('Loading') }}
      .edit-modal-status(v-else-if="snapshot.status === 'error'" data-testid="edit-peer-error") {{ t('Error.AnError') }}
      template(v-else="")
        section.edit-modal-section.edit-modal-section--padded(v-if="snapshot.canChangeInfo")
          .edit-peer-identity
            .edit-peer-avatar-column
              button.edit-peer-avatar-btn(type="button" :aria-label="t('EditPeer.ChangePhoto')" :disabled="!snapshot.canChangeInfo" data-testid="edit-peer-avatar-btn" @click="controller.pickPhoto()")
                img.edit-peer-avatar-preview(v-if="snapshot.pendingPhotoPreviewUrl" :src="snapshot.pendingPhotoPreviewUrl" alt="")
                PeerProfileAvatar(v-else="" :controller-factory="avatarControllerFactory" :deleted="snapshot.pendingPhotoDeleted" :middleware="middleware" :peer-id="snapshot.peerId" :size="72")
                span.edit-peer-avatar-overlay(aria-hidden="true")
                  span.tgico {{ getIconContent('cameraadd') }}
              button.edit-peer-remove-photo(v-if="snapshot.hasPhoto" type="button" data-testid="edit-peer-remove-photo" @click="controller.removePhoto()") {{ t('EditPeer.RemovePhoto') }}
            .edit-peer-title-column
              .edit-modal-field(:class="{'is-invalid': snapshot.titleInvalid}")
                label.edit-modal-field-label(for="edit-peer-title") {{ snapshot.titleLabel }}
                .edit-peer-title-input-row
                  input#edit-peer-title.edit-modal-input(ref="titleInput" type="text" maxlength="255" autocomplete="off" data-testid="edit-peer-title" :value="snapshot.title" :disabled="!snapshot.canChangeInfo" @input="controller.setTitle($event.target.value)")
                  button.edit-peer-emoji-btn(ref="titleEmojiButton" type="button" :aria-label="t('Emoji')" :disabled="!snapshot.canChangeInfo" data-testid="edit-peer-title-emoji" @click="openTitleEmoji")
                    span.tgico(aria-hidden="true") {{ getIconContent('smile') }}
          .edit-peer-description
            StandardTextarea(variant="underline" input-id="edit-peer-about" input-test-id="edit-peer-about" name="peer-description" :rows="1" :maxlength="255" :label="t('DescriptionPlaceholder')" :model-value="snapshot.about" :disabled="!snapshot.canChangeInfo" @update:model-value="controller.setAbout($event)")

        .edit-modal-divider(v-if="snapshot.canChangeInfo && snapshot.hasCoreSettings")

        section.edit-modal-section(v-if="snapshot.hasCoreSettings" data-testid="edit-peer-core-section")
          button.edit-modal-row(v-for="row in snapshot.coreRows" :key="row.id" type="button" :data-testid="row.testId" @click="controller.runRowAction(row.action)")
            span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent(row.icon) }}
            span.edit-modal-row-label {{ row.label }}
            span.edit-modal-row-value(v-if="row.value" :data-testid="row.valueTestId") {{ row.value }}

          .edit-modal-row.edit-modal-row--static(v-if="snapshot.showTopics" data-testid="edit-peer-topics-row")
            span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('topics') }}
            span.edit-modal-row-label {{ t('Topics') }}
            DsSwitch(:checked="snapshot.topics" :aria-label="t('Topics')" test-id="edit-peer-topics" @change="controller.toggleTopics($event)")

          template(v-if="snapshot.isChannel && snapshot.canChangeAppearance")
            button.edit-modal-row(type="button" :aria-expanded="snapshot.appearanceOpen ? 'true' : 'false'" data-testid="edit-peer-appearance" @click="controller.toggleAppearance()")
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('colorize') }}
              span.edit-modal-row-label {{ t('ChatAppearance') }}
              span.peer-color-pill(:class="snapshot.appearancePillClass" data-testid="edit-peer-appearance-pill") {{ snapshot.appearancePillLabel }}
            PeerAppearancePicker(v-if="snapshot.appearanceOpen" :peer-name="snapshot.appearancePeerName" :channel-color="snapshot.channelColor" :profile-color="snapshot.profileColor" :default-color-index="snapshot.effectiveColorIndex" :default-profile-color-index="snapshot.effectiveProfileColorIndex" :boosts-level="snapshot.boostsLevel" :has-emoji-status="snapshot.hasEmojiStatus" :t="t" @update:channel-color="controller.updateChannelColor($event)" @update:profile-color="controller.updateProfileColor($event)" @pick-emoji-status="controller.pickEmojiStatus($event)")

          template(v-if="snapshot.broadcastToggles.length")
            .edit-modal-row.edit-modal-row--static(v-for="toggle in snapshot.broadcastToggles" :key="toggle.id" :data-testid="toggle.rowTestId")
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent(toggle.icon) }}
              span.edit-modal-row-label {{ toggle.label }}
              DsSwitch(:checked="toggle.checked" :aria-label="toggle.label" :test-id="toggle.testId" @change="controller.runToggle(toggle.id, $event)")
            p.edit-modal-caption {{ t('ChannelSignMessagesInfo') }}

          .edit-peer-location(v-if="snapshot.canChangeLocation" data-testid="edit-peer-location")
            .edit-modal-row.edit-modal-row--static
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('location') }}
              span.edit-modal-row-label {{ t('ChatLocation') }}
              button.edit-peer-remove-photo(v-if="snapshot.hasLocation" type="button" data-testid="edit-peer-location-clear" @click="controller.clearLocation()") {{ t('ChatLocationClear') }}
            .edit-peer-location-fields
              .edit-modal-field
                label.edit-modal-field-label(for="edit-peer-location-address") {{ t('ChatLocationAddress') }}
                input#edit-peer-location-address.edit-modal-input(type="text" maxlength="255" data-testid="edit-peer-location-address" :value="snapshot.locationAddress" @input="controller.setLocationAddress($event.target.value)")
              .edit-peer-location-coords
                .edit-modal-field(:class="{'is-invalid': !snapshot.locationValid}")
                  label.edit-modal-field-label(for="edit-peer-location-lat") {{ t('ChatLocationLatitude') }}
                  input#edit-peer-location-lat.edit-modal-input(type="text" inputmode="decimal" data-testid="edit-peer-location-latitude" :value="snapshot.locationLatitude" @input="controller.setLocationLatitude($event.target.value)")
                .edit-modal-field(:class="{'is-invalid': !snapshot.locationValid}")
                  label.edit-modal-field-label(for="edit-peer-location-lng") {{ t('ChatLocationLongitude') }}
                  input#edit-peer-location-lng.edit-modal-input(type="text" inputmode="decimal" data-testid="edit-peer-location-longitude" :value="snapshot.locationLongitude" @input="controller.setLocationLongitude($event.target.value)")
              p.edit-modal-caption(v-if="!snapshot.locationValid" data-testid="edit-peer-location-invalid") {{ t('ChatLocationInvalid') }}

        .edit-modal-divider(v-if="snapshot.hasManagementRows")

        section.edit-modal-section(v-if="snapshot.hasManagementRows" data-testid="edit-peer-manage-section")
          button.edit-modal-row(v-for="row in snapshot.managementRows" :key="row.id" type="button" :data-testid="row.testId" @click="controller.runRowAction(row.action)")
            span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent(row.icon) }}
            span.edit-modal-row-label {{ row.label }}
            span.edit-modal-row-value(v-if="row.value" :data-testid="row.valueTestId") {{ row.value }}

        template(v-if="snapshot.communityRow")
          .edit-modal-divider
          section.edit-modal-section(data-testid="edit-peer-community-section")
            button.edit-modal-row(type="button" :data-testid="snapshot.communityRow.testId" @click="controller.runRowAction('community')")
              span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent(snapshot.communityRow.icon) }}
              span.edit-modal-row-label {{ snapshot.communityRow.label }}
              span.edit-modal-row-value(v-if="snapshot.communityRow.value" :data-testid="snapshot.communityRow.valueTestId") {{ snapshot.communityRow.value }}
            p.edit-modal-caption(v-if="snapshot.communityRow.caption" data-testid="edit-peer-community-caption") {{ snapshot.communityRow.caption }}

        .edit-modal-divider(v-if="snapshot.canDeleteChat")

        section.edit-modal-section(v-if="snapshot.canDeleteChat")
          button.edit-modal-row.edit-modal-row--danger(type="button" data-testid="edit-peer-delete" @click="controller.deletePeer()")
            span.edit-modal-row-icon.tgico(aria-hidden="true") {{ getIconContent('delete') }}
            span.edit-modal-row-label {{ snapshot.deleteLabel }}

    footer.edit-modal-footer
      button.edit-modal-btn.edit-modal-btn--secondary(type="button" data-testid="edit-peer-cancel" @click="controller.close()") {{ t('Cancel') }}
      button.edit-modal-btn(type="button" :disabled="snapshot.saveDisabled" data-testid="edit-peer-save" @click="controller.save(focusTitle)") {{ t('Save') }}
</template>

<style scoped lang="scss">
@use './editPeerModal';

.edit-peer-identity {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-4);
}

.edit-peer-avatar-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-1-5);
  flex: 0 0 auto;
}

.edit-peer-avatar-btn {
  position: relative;
  display: block;
  width: var(--ds-size-72);
  height: var(--ds-size-72);
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-round);
  background: transparent;
  overflow: hidden;
  cursor: pointer;
}

.edit-peer-avatar-btn:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-0-5);
}

.edit-peer-avatar-preview {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.edit-peer-avatar-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ds-black-35);
  color: var(--ds-color-white);
  font-size: var(--ds-text-3xl);
  opacity: 0;
  transition: opacity var(--ds-duration-fast) var(--ds-ease-standard);
}

.edit-peer-avatar-btn:hover .edit-peer-avatar-overlay,
.edit-peer-avatar-btn:focus-visible .edit-peer-avatar-overlay {
  opacity: 1;
}

.edit-peer-remove-photo {
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border: 0;
  border-radius: var(--ds-radius-sm);
  background: transparent;
  color: var(--danger-color);
  font-family: inherit;
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.edit-peer-remove-photo:hover,
.edit-peer-remove-photo:focus-visible {
  background: var(--ds-hover-danger);
  outline: none;
}

.edit-peer-title-column {
  flex: 1 1 auto;
  min-width: 0;
  padding-top: var(--ds-space-1);
}

.edit-peer-title-input-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1-5);
}

.edit-peer-emoji-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-7);
  height: var(--ds-space-7);
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-round);
  background: transparent;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-2xl);
  line-height: var(--ds-leading-none);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard), color var(--ds-duration-fast) var(--ds-ease-standard);
}

.edit-peer-emoji-btn:hover:not(:disabled),
.edit-peer-emoji-btn:focus-visible:not(:disabled) {
  background: var(--ds-hover-surface);
  color: var(--primary-color);
  outline: none;
}

.edit-peer-emoji-btn:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.edit-peer-description {
  margin-top: var(--ds-space-3);
}

.edit-peer-location-fields {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  padding: 0 var(--ds-space-5) var(--ds-space-3);
}

.edit-peer-location-coords {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--ds-space-3);
}
</style>
