<script setup>
import AdsToggle from '@components/vueTabs/AdsToggle.vue';
import backend from '@backend';
import {nextTick, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import PeerProfileAvatar from '@components/profile/PeerProfileAvatar.vue';
import PeerAppearancePicker from '@components/profile/PeerAppearancePicker.vue';
import EditModalCloseButton from '@components/profile/EditModalCloseButton.vue';
import {createEditPeerModalController} from '@components/profile/editPeerModalController';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import Switch from '@/vue/common/inputs/Switch.vue';

const props = defineProps({
  chatId: {type: Number, required: true},
  controller: {type: Object, required: false},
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
  void controller.openTitleEmoji(
    titleEmojiButton.value?.$el || titleEmojiButton.value,
    titleInput.value?.inputEl || titleInput.value
  );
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
      EditModalCloseButton(:label="t('Close')" test-id="edit-peer-modal-close" @click="controller.close()")

    .edit-modal-body
      .edit-modal-status(v-if="snapshot.isLoading" data-testid="edit-peer-loading") {{ t('Loading') }}
      .edit-modal-status(v-else-if="snapshot.status === 'error'" data-testid="edit-peer-error") {{ t('Error.AnError') }}
      template(v-else="")
        section.edit-modal-section.edit-modal-section--padded(v-if="snapshot.canChangeInfo")
          .edit-peer-identity
            .edit-peer-avatar-column
              Button.edit-peer-avatar-btn(variant="subtle" size="sm" :aria-label="t('EditPeer.ChangePhoto')" :disabled="!snapshot.canChangeInfo" test-id="edit-peer-avatar-btn" @click="controller.pickPhoto()")
                img.edit-peer-avatar-preview(v-if="snapshot.pendingPhotoPreviewUrl" :src="snapshot.pendingPhotoPreviewUrl" alt="")
                PeerProfileAvatar(v-else="" :controller-factory="avatarControllerFactory" :deleted="snapshot.pendingPhotoDeleted" :middleware="middleware" :peer-id="snapshot.peerId" :size="72")
                span.edit-peer-avatar-overlay(aria-hidden="true")
                  Icon(name="cameraadd" size="xl")
              Button.edit-peer-remove-photo(v-if="snapshot.hasPhoto" variant="danger" size="xs" test-id="edit-peer-remove-photo" @click="controller.removePhoto()") {{ t('EditPeer.RemovePhoto') }}
            .edit-peer-title-column
              TextField(ref="titleInput" variant="underline" input-id="edit-peer-title" input-test-id="edit-peer-title" :label="snapshot.titleLabel" :maxlength="255" :model-value="snapshot.title" :disabled="!snapshot.canChangeInfo" :class="{'is-invalid': snapshot.titleInvalid}" @update:model-value="controller.setTitle($event)")
                template(#trailing="")
                  Button.edit-peer-emoji-btn(ref="titleEmojiButton" variant="subtle" size="xs" icon="smile" icon-size="lg" icon-only :aria-label="t('Emoji')" :disabled="!snapshot.canChangeInfo" test-id="edit-peer-title-emoji" @click="openTitleEmoji")
          .edit-peer-description
            Textarea(variant="underline" input-id="edit-peer-about" input-test-id="edit-peer-about" name="peer-description" :rows="1" :maxlength="255" :label="t('DescriptionPlaceholder')" :model-value="snapshot.about" :disabled="!snapshot.canChangeInfo" @update:model-value="controller.setAbout($event)")

        .edit-modal-divider(v-if="snapshot.canChangeInfo && snapshot.hasCoreSettings")

        section.edit-modal-section(v-if="snapshot.hasCoreSettings" data-testid="edit-peer-core-section")
          Button.edit-modal-row(v-for="row in snapshot.coreRows" :key="row.id" variant="subtle" size="md" full-width :test-id="row.testId" @click="controller.runRowAction(row.action)")
            Icon.edit-modal-row-icon(:name="row.icon" size="lg")
            span.edit-modal-row-label {{ row.label }}
            span.edit-modal-row-value(v-if="row.value" :data-testid="row.valueTestId") {{ row.value }}

          .edit-modal-row.edit-modal-row--static(v-if="snapshot.showTopics" data-testid="edit-peer-topics-row")
            Icon.edit-modal-row-icon(name="topics" size="lg")
            span.edit-modal-row-label {{ t('Topics') }}
            Switch(:checked="snapshot.topics" :aria-label="t('Topics')" test-id="edit-peer-topics" @change="controller.toggleTopics($event)")

          template(v-if="snapshot.isChannel && snapshot.canChangeAppearance")
            Button.edit-modal-row(variant="subtle" size="md" full-width :aria-expanded="snapshot.appearanceOpen ? 'true' : 'false'" test-id="edit-peer-appearance" @click="controller.toggleAppearance()")
              Icon.edit-modal-row-icon(name="colorize" size="lg")
              span.edit-modal-row-label {{ t('ChatAppearance') }}
              span.peer-color-pill(:class="snapshot.appearancePillClass" data-testid="edit-peer-appearance-pill") {{ snapshot.appearancePillLabel }}
            PeerAppearancePicker(v-if="snapshot.appearanceOpen" :peer-name="snapshot.appearancePeerName" :channel-color="snapshot.channelColor" :profile-color="snapshot.profileColor" :default-color-index="snapshot.effectiveColorIndex" :default-profile-color-index="snapshot.effectiveProfileColorIndex" :boosts-level="snapshot.boostsLevel" :has-emoji-status="snapshot.hasEmojiStatus" :t="t" @update:channel-color="controller.updateChannelColor($event)" @update:profile-color="controller.updateProfileColor($event)" @pick-emoji-status="controller.pickEmojiStatus($event)")

          template(v-if="snapshot.broadcastToggles.length")
            .edit-modal-row.edit-modal-row--static(v-for="toggle in snapshot.broadcastToggles" :key="toggle.id" :data-testid="toggle.rowTestId")
              Icon.edit-modal-row-icon(:name="toggle.icon" size="lg")
              span.edit-modal-row-label {{ toggle.label }}
              Switch(:checked="toggle.checked" :aria-label="toggle.label" :test-id="toggle.testId" @change="controller.runToggle(toggle.id, $event)")
            p.edit-modal-caption {{ t('ChannelSignMessagesInfo') }}

          .edit-peer-location(v-if="snapshot.canChangeLocation" data-testid="edit-peer-location")
            .edit-modal-row.edit-modal-row--static
              Icon.edit-modal-row-icon(name="location" size="lg")
              span.edit-modal-row-label {{ t('ChatLocation') }}
              Button.edit-peer-remove-photo(v-if="snapshot.hasLocation" variant="danger" size="xs" test-id="edit-peer-location-clear" @click="controller.clearLocation()") {{ t('ChatLocationClear') }}
            .edit-peer-location-fields
              TextField(variant="underline" input-id="edit-peer-location-address" input-test-id="edit-peer-location-address" :label="t('ChatLocationAddress')" :maxlength="255" :model-value="snapshot.locationAddress" @update:model-value="controller.setLocationAddress($event)")
              .edit-peer-location-coords
                TextField(variant="underline" input-id="edit-peer-location-lat" input-test-id="edit-peer-location-latitude" inputmode="decimal" :label="t('ChatLocationLatitude')" :class="{'is-invalid': !snapshot.locationValid}" :model-value="snapshot.locationLatitude" @update:model-value="controller.setLocationLatitude($event)")
                TextField(variant="underline" input-id="edit-peer-location-lng" input-test-id="edit-peer-location-longitude" inputmode="decimal" :label="t('ChatLocationLongitude')" :class="{'is-invalid': !snapshot.locationValid}" :model-value="snapshot.locationLongitude" @update:model-value="controller.setLocationLongitude($event)")
              p.edit-modal-caption(v-if="!snapshot.locationValid" data-testid="edit-peer-location-invalid") {{ t('ChatLocationInvalid') }}

        AdsToggle(v-if="snapshot.isBroadcast && snapshot.isCreator && backend.supports('channels.sponsoredMessages')" :peer-id="chatId.toPeerId(true)" :t="t")
        .edit-modal-divider(v-if="snapshot.hasManagementRows")

        section.edit-modal-section(v-if="snapshot.hasManagementRows" data-testid="edit-peer-manage-section")
          Button.edit-modal-row(v-for="row in snapshot.managementRows" :key="row.id" variant="subtle" size="md" full-width :test-id="row.testId" @click="controller.runRowAction(row.action)")
            Icon.edit-modal-row-icon(:name="row.icon" size="lg")
            span.edit-modal-row-label {{ row.label }}
            span.edit-modal-row-value(v-if="row.value" :data-testid="row.valueTestId") {{ row.value }}

        template(v-if="snapshot.communityRow")
          .edit-modal-divider
          section.edit-modal-section(data-testid="edit-peer-community-section")
            Button.edit-modal-row(variant="subtle" size="md" full-width :test-id="snapshot.communityRow.testId" @click="controller.runRowAction('community')")
              Icon.edit-modal-row-icon(:name="snapshot.communityRow.icon" size="lg")
              span.edit-modal-row-label {{ snapshot.communityRow.label }}
              span.edit-modal-row-value(v-if="snapshot.communityRow.value" :data-testid="snapshot.communityRow.valueTestId") {{ snapshot.communityRow.value }}
            p.edit-modal-caption(v-if="snapshot.communityRow.caption" data-testid="edit-peer-community-caption") {{ snapshot.communityRow.caption }}

        .edit-modal-divider(v-if="snapshot.canDeleteChat")

        section.edit-modal-section(v-if="snapshot.canDeleteChat")
          Button.edit-modal-row.edit-modal-row--danger(variant="danger" size="md" full-width test-id="edit-peer-delete" @click="controller.deletePeer()")
            Icon.edit-modal-row-icon(name="delete" size="lg")
            span.edit-modal-row-label {{ snapshot.deleteLabel }}

    footer.edit-modal-footer
      Button.edit-modal-btn.edit-modal-btn--secondary(variant="subtle" size="sm" test-id="edit-peer-cancel" @click="controller.close()") {{ t('Cancel') }}
      Button.edit-modal-btn(variant="ghost" size="sm" :disabled="snapshot.saveDisabled" test-id="edit-peer-save" @click="controller.save(focusTitle)") {{ t('Save') }}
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
  min-height: var(--ds-size-72);
  padding: 0;
  border-radius: var(--ds-radius-round);
  overflow: hidden;
}

.edit-peer-avatar-btn :deep(.ds-button__label) {
  display: block;
  width: 100%;
  height: 100%;
}

.edit-modal-row :deep(.ds-button__label) {
  display: flex;
  align-items: center;
  gap: var(--ds-space-4);
  width: 100%;
  min-width: 0;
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
  min-height: auto;
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  border-radius: var(--ds-radius-sm);
}

.edit-peer-title-column {
  flex: 1 1 auto;
  min-width: 0;
  padding-top: var(--ds-space-1);
}

.edit-peer-emoji-btn {
  flex: 0 0 auto;
  width: var(--ds-space-7);
  height: var(--ds-space-7);
  min-height: var(--ds-space-7);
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
