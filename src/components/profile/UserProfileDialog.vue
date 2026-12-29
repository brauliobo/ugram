<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import appNavigationController from '@components/appNavigationController';
import {getIconContent} from '@components/icon';
import {getUserProfileDialogMoreActions} from '@components/profile/userProfileDialogController';
import {ProfileDialogSection} from '@components/profile/userProfileDialogModel';
import PeerProfileAvatar from './PeerProfileAvatar.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  t: {type: Function, required: true}
});

const snapshot = ref(props.controller.getSnapshot());
const menu = ref();
const moreButton = ref();
const menuOpen = ref(false);
let unsubscribe;
let unregisterEscapeHandler;

const moreActions = computed(() => getUserProfileDialogMoreActions()
  .filter((item) => snapshot.value.capabilities[item.capability]));

const isUnavailable = computed(() => !!(snapshot.value.isDeleted || snapshot.value.unavailable));

const displayName = computed(() => (
  snapshot.value.name || (isUnavailable.value ? props.t('HiddenName') : '')
));

const displayStatus = computed(() => (
  snapshot.value.status ||
  (snapshot.value.isDeleted ? props.t('ALongTimeAgo') : (snapshot.value.unavailable ? props.t('StarGiftUnavailableTitle') : ''))
));

const hasBasicInfo = computed(() => !!(
  snapshot.value.phone ||
  snapshot.value.username ||
  snapshot.value.location ||
  snapshot.value.about ||
  snapshot.value.birthday ||
  snapshot.value.contactNote
));

const hasNavigationSection = computed(() => !!(
  snapshot.value.capabilities.addContact ||
  entry(ProfileDialogSection.posts)?.visible ||
  entry(ProfileDialogSection.sharedMedia)?.visible ||
  entry(ProfileDialogSection.commonGroups)?.visible
));

function retry() {
  void props.controller.refresh();
}

function entry(section) {
  return snapshot.value.entries.find((item) => item.section === section);
}

function runAction(action, value) {
  menuOpen.value = false;
  return props.controller.runAction(action, value);
}

async function toggleMenu() {
  menuOpen.value = !menuOpen.value;
  if(menuOpen.value) {
    await nextTick();
    menu.value?.querySelector('[role="menuitem"]')?.focus();
  }
}

function closeMenu({restoreFocus = false} = {}) {
  if(!menuOpen.value) return;
  menuOpen.value = false;
  if(restoreFocus) nextTick(() => moreButton.value?.focus());
}

function onDocumentPointerDown(event) {
  if(menuOpen.value && !menu.value?.contains(event.target) && event.target !== moreButton.value) {
    closeMenu();
  }
}

function onMenuKeydown(event) {
  if(event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  closeMenu({restoreFocus: true});
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  unregisterEscapeHandler = appNavigationController.registerEscapeHandler(() => {
    if(!menuOpen.value) return true;
    closeMenu({restoreFocus: true});
    return false;
  });
  document.addEventListener('pointerdown', onDocumentPointerDown);
  void props.controller.refresh();
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  unregisterEscapeHandler?.();
  unregisterEscapeHandler = undefined;
  unsubscribe?.();
  unsubscribe = undefined;
  props.controller.dispose();
});
</script>

<template lang="pug">
.profile-content.user-profile-dialog-content(
  data-testid="user-profile-dialog"
  :aria-busy="snapshot.loading"
)
  header.user-profile-dialog-header(data-testid="user-profile-dialog-header")
    button.user-profile-dialog-avatar(
      type="button"
      aria-label="Open profile photo"
      :disabled="isUnavailable"
      @click="runAction('openAvatar')"
    )
      PeerProfileAvatar(
        :deleted="isUnavailable"
        :middleware="middleware"
        :peer-id="snapshot.peerId"
        :size="120"
      )
    .user-profile-dialog-identity
      h1.profile-name {{ displayName }}
      p.profile-subtitle(v-if="displayStatus") {{ displayStatus }}

  .user-profile-dialog-actions(v-if="!isUnavailable" data-testid="profile-primary-actions")
    button.user-profile-dialog-action(
      type="button"
      :disabled="!snapshot.capabilities.message"
      :aria-label="t('Message')"
      @click="runAction('message')"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('message') }}
      span {{ t('Message') }}
    button.user-profile-dialog-action(
      type="button"
      :disabled="!!snapshot.error"
      :aria-label="snapshot.muted ? t('ChatList.Context.Unmute') : t('ChatList.Context.Mute')"
      @click="runAction('toggleMute', !snapshot.muted)"
    )
      span.tgico(aria-hidden="true") {{ getIconContent(snapshot.muted ? 'unmute' : 'mute') }}
      span {{ snapshot.muted ? t('ChatList.Context.Unmute') : t('ChatList.Context.Mute') }}
    button.user-profile-dialog-action(
      type="button"
      :disabled="!snapshot.capabilities.call"
      :aria-label="t('Call')"
      @click="runAction('call')"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('phone') }}
      span {{ t('Call') }}
    .user-profile-dialog-more
      button.user-profile-dialog-action(
        ref="moreButton"
        type="button"
        aria-haspopup="menu"
        :disabled="!moreActions.length"
        :aria-expanded="menuOpen"
        :aria-label="t('More')"
        @click.stop="toggleMenu"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('more') }}
        span {{ t('More') }}
      .btn-menu.active.user-profile-dialog-menu(
        v-if="menuOpen"
        ref="menu"
        role="menu"
        @keydown="onMenuKeydown"
      )
        button.btn-menu-item(
          v-for="item in moreActions"
          :key="item.action"
          type="button"
          role="menuitem"
          @click="runAction(item.action)"
        )
          span.tgico(:class="item.icon" aria-hidden="true") {{ getIconContent(item.icon) }}
          span {{ t(item.text) }}

  .user-profile-dialog-loading(v-if="snapshot.loading" data-testid="profile-sections-loading")
    .user-profile-dialog-loading-line
    .user-profile-dialog-loading-line
  section.user-profile-dialog-section.user-profile-dialog-notice(
    v-else-if="isUnavailable"
    data-testid="profile-unavailable-notice"
    role="status"
  )
    .user-profile-dialog-row
      span.tgico(aria-hidden="true") {{ getIconContent('info') }}
      .user-profile-dialog-copy
        .user-profile-dialog-title {{ snapshot.isDeleted ? t('HiddenName') : t('StarGiftUnavailableTitle') }}
        .user-profile-dialog-subtitle {{ snapshot.isDeleted ? t('Deleted') : t('ALongTimeAgo') }}
  section.user-profile-dialog-section.user-profile-dialog-error(
    v-else-if="snapshot.error"
    data-testid="profile-load-error"
    role="alert"
  )
    .user-profile-dialog-error-body
      span.tgico(aria-hidden="true") {{ getIconContent('info') }}
      p.user-profile-dialog-error-text {{ t('Error.AnError') }}
      button.user-profile-dialog-retry(
        type="button"
        data-testid="profile-retry-button"
        @click="retry"
      ) {{ t('Retry') }}
  template(v-else)
    section.user-profile-dialog-section(v-if="hasBasicInfo")
      .user-profile-dialog-row(v-if="snapshot.phone")
        span.tgico(aria-hidden="true") {{ getIconContent('phone') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.phone }}
          .user-profile-dialog-subtitle {{ t('Phone') }}
      .user-profile-dialog-row(v-if="snapshot.username")
        span.tgico(aria-hidden="true") {{ getIconContent('username') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.username }}
          .user-profile-dialog-subtitle {{ t('Username') }}
        button.user-profile-dialog-trailing-action(
          type="button"
          :aria-label="t('QRCode.Title')"
          @click="runAction('qr')"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('qr') }}
      .user-profile-dialog-row(v-if="snapshot.location")
        span.tgico(aria-hidden="true") {{ getIconContent('location') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.location }}
          .user-profile-dialog-subtitle {{ t('ChatLocation') }}
      .user-profile-dialog-row(v-if="snapshot.about")
        span.tgico(aria-hidden="true") {{ getIconContent('info') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.about }}
          .user-profile-dialog-subtitle {{ t('About') }}
      button.user-profile-dialog-row(
        v-if="snapshot.birthday"
        type="button"
        data-profile-action="birthday"
        :aria-label="snapshot.birthday.label"
        @click="runAction('birthday', snapshot.birthday)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('gift') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.birthday.label }}
          .user-profile-dialog-subtitle {{ t('Birthday') }}
        span.tgico(aria-hidden="true") {{ getIconContent('calendar') }}
      .user-profile-dialog-row(v-if="snapshot.contactNote")
        span.tgico(aria-hidden="true") {{ getIconContent('note') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.contactNote }}
          .user-profile-dialog-subtitle {{ t('Note') }}

    section.user-profile-dialog-section(v-if="snapshot.link || snapshot.hasSavedMusic || snapshot.personalChannel || snapshot.stories?.length")
      button.user-profile-dialog-row(v-if="snapshot.link" data-testid="user-profile-dialog-link" type="button" @click="runAction('copy', `https://${snapshot.link}`)")
        span.tgico(aria-hidden="true") {{ getIconContent('link') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.link }}
          .user-profile-dialog-subtitle {{ t('SetUrlPlaceholder') }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.user-profile-dialog-row(v-if="snapshot.hasSavedMusic" data-testid="user-profile-dialog-open-saved-music" type="button" @click="runAction('openSavedMusic')")
        span.tgico(aria-hidden="true") {{ getIconContent('note') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.music?.label || t('SavedMusic') }}
          .user-profile-dialog-subtitle {{ t('SavedMusic') }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.user-profile-dialog-row(v-if="snapshot.personalChannel" type="button" @click="runAction('openPersonalChannel', snapshot.personalChannel)")
        span.tgico(aria-hidden="true") {{ getIconContent('channel') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.personalChannel.title }}
          .user-profile-dialog-subtitle {{ t('AccDescrChannel') }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.user-profile-dialog-row(v-if="snapshot.stories?.length" data-testid="user-profile-dialog-open-stories" type="button" @click="runAction('openStories')")
        span.tgico(aria-hidden="true") {{ getIconContent('story') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('ProfileStories') }}
          .user-profile-dialog-subtitle {{ snapshot.postsCount }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      .user-profile-dialog-story-previews(v-if="snapshot.stories?.length" data-testid="user-profile-dialog-stories")
        button.user-profile-dialog-story(v-for="story in snapshot.stories" :key="story.id" type="button" :aria-label="`${t('ProfileStories')} ${story.id}`" @click="runAction('openStory', story)")
          span.tgico(aria-hidden="true") {{ getIconContent('story') }}

    section.user-profile-dialog-section(v-if="snapshot.pinnedGifts?.length" data-testid="user-profile-dialog-pinned-gifts")
      h2.user-profile-dialog-section-title {{ t('Profile.PinnedGifts') }}
      .user-profile-dialog-gifts
        button.user-profile-dialog-gift(v-for="gift in snapshot.pinnedGifts" :key="gift.saved?.msg_id || gift.id" type="button" :aria-label="`${t('Gift')} ${gift.id || ''}`" @click="runAction('openGift', gift)")
          span.tgico(aria-hidden="true") {{ getIconContent('gift') }}

    section.user-profile-dialog-section(v-if="snapshot.botInfo || snapshot.bot")
      button.user-profile-dialog-row(v-if="snapshot.botInfo?.privacy_policy_url" type="button" @click="runAction('openBotPrivacy', snapshot.botInfo)")
        span.tgico(aria-hidden="true") {{ getIconContent('privacypolicy') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('BotPrivacyPolicy') }}
      button.user-profile-dialog-row(v-if="snapshot.botInfo?.menu_button" type="button" @click="runAction('openBotApp')")
        span.tgico(aria-hidden="true") {{ getIconContent('bot') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('PeerInfo.AppFooter') }}

    section.user-profile-dialog-section(v-if="snapshot.dataCenter")
      .user-profile-dialog-row
        span.tgico(aria-hidden="true") {{ getIconContent('info') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('Profile.DataCenterValue', [snapshot.dataCenter]) }}
          .user-profile-dialog-subtitle {{ t('Profile.DataCenter') }}

    section.user-profile-dialog-section(v-if="hasNavigationSection")
      button.user-profile-dialog-row.user-profile-dialog-dedicated(
        v-if="snapshot.capabilities.addContact"
        type="button"
        :aria-label="t('AddContact')"
        @click="runAction('addContact')"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('adduser') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('AddContact') }}
      button.user-profile-dialog-row(
        v-if="entry(ProfileDialogSection.posts)?.visible"
        type="button"
        :aria-label="t('ProfileStories')"
        @click="runAction('openSection', ProfileDialogSection.posts)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('story') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('ProfileStories') }}
          .user-profile-dialog-subtitle {{ entry(ProfileDialogSection.posts).count }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.user-profile-dialog-row(
        v-if="entry(ProfileDialogSection.sharedMedia)?.visible"
        type="button"
        :aria-label="t('PeerInfo.SharedMedia')"
        @click="runAction('openSection', ProfileDialogSection.sharedMedia)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('image') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('PeerInfo.SharedMedia') }}
          .user-profile-dialog-subtitle {{ t('Profile.ItemsCount', [entry(ProfileDialogSection.sharedMedia).count]) }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.user-profile-dialog-row(
        v-if="entry(ProfileDialogSection.commonGroups)?.visible"
        type="button"
        :aria-label="t('CommonGroups', [entry(ProfileDialogSection.commonGroups).count])"
        @click="runAction('openSection', ProfileDialogSection.commonGroups)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('group') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('CommonGroups', [entry(ProfileDialogSection.commonGroups).count]) }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}

    section.user-profile-dialog-section(v-if="snapshot.capabilities.block || snapshot.capabilities.unblock")
      button.user-profile-dialog-row.user-profile-dialog-danger(
        type="button"
        :aria-label="snapshot.capabilities.block ? t('BlockUser') : t('Unblock')"
        @click="runAction(snapshot.capabilities.block ? 'block' : 'unblock')"
      )
        span.tgico(aria-hidden="true") {{ getIconContent(snapshot.capabilities.block ? 'lock' : 'lockoff') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.capabilities.block ? t('BlockUser') : t('Unblock') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.user-profile-dialog-content {
  width: 100%;
  min-width: 0;
}

.user-profile-dialog-header {
  display: grid;
  justify-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-8) var(--ds-space-6) var(--ds-space-4);
  background: var(--surface-color, var(--background-color));
}

.user-profile-dialog-avatar {
  display: block;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  padding: 0;
  border: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-round);
  background: transparent;
  cursor: pointer;
}

.user-profile-dialog-avatar :deep(.session-avatar),
.user-profile-dialog-avatar :deep(.profile-avatar) {
  width: 100%;
  height: 100%;
}

.user-profile-dialog-identity {
  display: grid;
  min-width: 0;
  max-width: 100%;
  justify-items: center;
  gap: var(--ds-space-0-5);
  text-align: center;
}

.profile-name,
.profile-subtitle {
  overflow: hidden;
  max-width: 100%;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-profile-dialog-actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ds-space-3);
  padding: var(--ds-space-4) var(--ds-space-6) var(--ds-space-5);
  background: var(--surface-color, var(--background-color));
}

.user-profile-dialog-action {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: var(--ds-size-72);
  padding: var(--ds-space-2-5) var(--ds-space-1-5);
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-1-5);
  border: 0;
  border-radius: var(--ds-radius-lg);
  color: var(--primary-text-color);
  background: transparent;
  cursor: pointer;
}

.user-profile-dialog-action:disabled {
  cursor: default;
  opacity: .45;
}

.user-profile-dialog-action:not(:disabled):hover,
.user-profile-dialog-action:not(:disabled):focus-visible {
  background: var(--light-secondary-text-color);
}

.user-profile-dialog-action .tgico {
  font-size: var(--ds-text-3xl);
}

.user-profile-dialog-action span:last-child {
  overflow: hidden;
  width: 100%;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-profile-dialog-more {
  position: relative;
}

.user-profile-dialog-menu {
  position: absolute;
  z-index: 4;
  inset-block-start: calc(100% + var(--ds-space-1));
  inset-inline-end: 0;
  display: grid;
  min-width: var(--ds-size-192);
}

.user-profile-dialog-section {
  margin: var(--ds-space-2-5) 0;
  padding: var(--ds-space-2) 0;
  border-radius: var(--border-radius-big);
  background: var(--surface-color, var(--background-color));
}

.user-profile-dialog-section-title {
  margin: var(--ds-space-3) var(--ds-space-6) var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  font-weight: 600;
  line-height: var(--type-secondary-leading);
  text-transform: uppercase;
}

.user-profile-dialog-row {
  display: grid;
  grid-template-columns: var(--ds-space-10) minmax(0, 1fr) auto;
  align-items: center;
  width: 100%;
  min-height: var(--ds-space-15);
  padding: var(--ds-space-2-5) var(--ds-space-6);
  border: 0;
  color: inherit;
  text-align: start;
  background: transparent;
}

button.user-profile-dialog-row {
  cursor: pointer;
}

button.user-profile-dialog-row:hover,
button.user-profile-dialog-row:focus-visible {
  background: var(--light-secondary-text-color);
}

.user-profile-dialog-copy {
  display: grid;
  min-width: 0;
}

.user-profile-dialog-title,
.user-profile-dialog-subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-profile-dialog-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

.user-profile-dialog-dedicated {
  color: var(--primary-color);
}

.user-profile-dialog-danger {
  color: var(--danger-color);
}

.user-profile-dialog-trailing-action {
  display: grid;
  width: var(--ds-space-10);
  height: var(--ds-space-10);
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--secondary-text-color);
  background: transparent;
  cursor: pointer;
}

.user-profile-dialog-trailing-action:hover,
.user-profile-dialog-trailing-action:focus-visible {
  color: var(--primary-color);
  background: var(--light-secondary-text-color);
}

.user-profile-dialog-story-previews,
.user-profile-dialog-gifts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-2-5) var(--ds-space-6) var(--ds-space-3);
  overflow: hidden;
}

.user-profile-dialog-story,
.user-profile-dialog-gift {
  display: grid;
  width: var(--ds-space-12);
  height: var(--ds-space-12);
  flex: 0 0 var(--ds-space-12);
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--primary-color);
  background: var(--light-secondary-text-color);
  cursor: pointer;
}

.user-profile-dialog-story:hover,
.user-profile-dialog-story:focus-visible,
.user-profile-dialog-gift:hover,
.user-profile-dialog-gift:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-0-5);
}

.user-profile-dialog-avatar:disabled {
  cursor: default;
}

.user-profile-dialog-error-body {
  display: grid;
  justify-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-5) var(--ds-space-6);
  text-align: center;
}

.user-profile-dialog-error-body .tgico {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-3xl);
}

.user-profile-dialog-error-text {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

.user-profile-dialog-retry {
  min-height: var(--ds-space-9);
  padding: var(--ds-space-1-5) var(--ds-space-4);
  border: 0;
  border-radius: var(--ds-radius-pill);
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-14), transparent);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.user-profile-dialog-retry:hover,
.user-profile-dialog-retry:focus-visible {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-22), transparent);
}

.user-profile-dialog-loading {
  display: grid;
  gap: var(--ds-space-3);
  padding: var(--ds-space-4) var(--ds-space-6);
}

.user-profile-dialog-loading-line {
  height: var(--ds-space-4);
  border-radius: var(--ds-radius-md);
  background: var(--light-secondary-text-color);
}

.user-profile-dialog-loading-line:last-child {
  width: var(--ds-pct-70);
}

@media (max-width: bp.$mobile-max) {
  .user-profile-dialog-header {
    padding-block-start: var(--ds-space-6);
  }

  .user-profile-dialog-actions {
    gap: var(--ds-space-2);
    padding-inline: var(--ds-space-4);
  }
}
</style>
