<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import appNavigationController from '@components/appNavigationController';
import {getIconContent} from '@components/icon';
import {getUserProfileDialogMoreActions} from '@components/profile/userProfileDialogController';
import {ProfileDialogSection} from '@components/profile/userProfileDialogModel';
import {rgbIntToHex} from '@helpers/color';
import getPreviewURLFromThumb from '@helpers/getPreviewURLFromThumb';
import appDownloadManager from '@lib/appDownloadManager';
import PeerProfileAvatar from './PeerProfileAvatar.vue';
import ProfileAboutText from './ProfileAboutText.vue';
import ProfileBadges from './ProfileBadges.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  t: {type: Function, required: true}
});

const snapshot = ref(props.controller.getSnapshot());
const menu = ref();
const moreButton = ref();
const menuOpen = ref(false);
const previewUrls = ref({});
let unsubscribe;
let unregisterEscapeHandler;
let previewGeneration = 0;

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

const hasHighlightSection = computed(() => !!(
  snapshot.value.link ||
  snapshot.value.hasSavedMusic ||
  snapshot.value.personalChannel
));

const hasNavigationSection = computed(() => !!(
  snapshot.value.capabilities.addContact ||
  entry(ProfileDialogSection.posts)?.visible ||
  snapshot.value.stories?.length ||
  entry(ProfileDialogSection.sharedMedia)?.visible ||
  entry(ProfileDialogSection.commonGroups)?.visible
));

const canLaunchBotApp = computed(() => Boolean(
  snapshot.value.botInfo?.menu_button ||
  snapshot.value.botInfo?.main_app ||
  snapshot.value.user?.pFlags?.bot_has_main_app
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

function activateRow(event, action, value) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  runAction(action, value);
}

function stopRowKeydown(event) {
  event.stopPropagation();
}

function onAboutRowClick(event) {
  if(event.target?.closest?.('a')) return;
  if(window.getSelection?.()?.toString()) return;
  runAction('copy', snapshot.value.about);
}

function storyKey(story) {
  return `story:${story?.id}`;
}

function giftKey(gift) {
  return `gift:${gift?.saved?.msg_id || gift?.id}`;
}

function storyThumbUrl(story) {
  return previewUrls.value[storyKey(story)];
}

function giftThumbUrl(gift) {
  return previewUrls.value[giftKey(gift)];
}

function giftBackdropStyle(gift) {
  const backdrop = gift?.collectibleAttributes?.backdrop;
  if(!backdrop || backdrop.center_color === undefined || backdrop.edge_color === undefined) {
    return undefined;
  }
  return {
    background: `radial-gradient(circle at center, ${rgbIntToHex(backdrop.center_color)}, ${rgbIntToHex(backdrop.edge_color)})`
  };
}

function pickPreviewThumb(sizes) {
  if(!Array.isArray(sizes) || !sizes.length) return {};
  const stripped = sizes.find((size) => size?._ === 'photoStrippedSize' && size.bytes?.length);
  const full = sizes.find((size) => (
    size &&
    (size._ === 'photoSize' || size._ === 'photoSizeProgressive') &&
    size.type
  ));
  return {full, stripped};
}

function resolveStoryMediaTarget(story) {
  const media = story?.media;
  if(media?._ === 'messageMediaPhoto' && media.photo) {
    return {isSticker: false, media: media.photo, sizes: media.photo.sizes};
  }
  if(media?._ === 'messageMediaDocument' && media.document) {
    return {isSticker: false, media: media.document, sizes: media.document.thumbs};
  }
  return undefined;
}

function resolveGiftMediaTarget(gift) {
  const doc = gift?.sticker || gift?.collectibleAttributes?.model?.document || gift?.raw?.sticker;
  if(!doc) return undefined;
  return {isSticker: true, media: doc, sizes: doc.thumbs};
}

function setPreviewUrl(key, url, generation) {
  if(!url || generation !== previewGeneration) return;
  previewUrls.value = {...previewUrls.value, [key]: url};
}

function hydrateMediaPreview(key, target, generation) {
  if(!target?.media) return;
  const {full, stripped} = pickPreviewThumb(target.sizes);
  if(stripped) {
    try {
      const strippedUrl = getPreviewURLFromThumb(target.media, stripped, target.isSticker);
      setPreviewUrl(key, strippedUrl, generation);
    } catch{
      // Ignore malformed stripped thumb bytes.
    }
  }
  if(full && target.media.id && typeof appDownloadManager?.downloadMediaURL === 'function') {
    Promise.resolve(appDownloadManager.downloadMediaURL({media: target.media, thumb: full}))
      .then((url) => setPreviewUrl(key, url, generation))
      .catch(() => {});
  }
}

function refreshMediaPreviews() {
  const generation = ++previewGeneration;
  previewUrls.value = {};
  for(const story of snapshot.value.stories || []) {
    hydrateMediaPreview(storyKey(story), resolveStoryMediaTarget(story), generation);
  }
  for(const gift of snapshot.value.pinnedGifts || []) {
    hydrateMediaPreview(giftKey(gift), resolveGiftMediaTarget(gift), generation);
  }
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

watch(
  () => [snapshot.value.stories, snapshot.value.pinnedGifts],
  () => refreshMediaPreviews()
);

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  unregisterEscapeHandler = appNavigationController.registerEscapeHandler(() => {
    if(!menuOpen.value) return true;
    closeMenu({restoreFocus: true});
    return false;
  });
  document.addEventListener('pointerdown', onDocumentPointerDown);
  void props.controller.refresh();
  refreshMediaPreviews();
});

onBeforeUnmount(() => {
  previewGeneration++;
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
  header.user-profile-dialog-header(
    data-testid="user-profile-dialog-header"
    :style="snapshot.headerStyle"
  )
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
      .user-profile-dialog-name-row
        h1.profile-name {{ displayName }}
        ProfileBadges(:peer="snapshot.user" :t="t")
      p.profile-subtitle(v-if="displayStatus") {{ displayStatus }}
      button.user-profile-dialog-rating(
        v-if="snapshot.starsRating"
        type="button"
        data-testid="user-profile-dialog-rating"
        @click="runAction('rating', {user: snapshot.user, userFull: snapshot.fullUser})"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('star') }}
        span {{ snapshot.starsRating.level }}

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
  template(v-else-if="!snapshot.loading && !isUnavailable && !snapshot.error")
    section.user-profile-dialog-section(v-if="hasBasicInfo")
      button.user-profile-dialog-row(
        v-if="snapshot.phone"
        type="button"
        data-testid="user-profile-dialog-phone"
        @click="runAction('copy', snapshot.phone)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('phone') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.phone }}
          .user-profile-dialog-subtitle {{ t('Phone') }}
      .user-profile-dialog-row.user-profile-dialog-row-interactive(
        v-if="snapshot.username"
        role="button"
        tabindex="0"
        data-testid="user-profile-dialog-username"
        @click="runAction('copy', snapshot.username)"
        @keydown="activateRow($event, 'copy', snapshot.username)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('username') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.username }}
          .user-profile-dialog-subtitle {{ t('Username') }}
        button.user-profile-dialog-trailing-action(
          type="button"
          :aria-label="t('QRCode.Title')"
          @click.stop="runAction('qr')"
          @keydown="stopRowKeydown"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('qr') }}
      button.user-profile-dialog-row(
        v-if="snapshot.location"
        type="button"
        data-testid="user-profile-dialog-location"
        @click="runAction('copy', snapshot.location)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('location') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.location }}
          .user-profile-dialog-subtitle {{ t('ChatLocation') }}
      .user-profile-dialog-row.user-profile-dialog-row-multiline.user-profile-dialog-row-about(
        v-if="snapshot.about"
        data-testid="user-profile-dialog-about"
        @click="onAboutRowClick"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('info') }}
        .user-profile-dialog-copy
          ProfileAboutText(:text="snapshot.about" :peer="snapshot.user" :middleware="middleware")
          .user-profile-dialog-subtitle {{ t('UserBio') }}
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
      button.user-profile-dialog-row.user-profile-dialog-row-multiline(
        v-if="snapshot.contactNote"
        type="button"
        data-testid="user-profile-dialog-contact-note"
        @click="runAction('copy', snapshot.contactNote)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('note') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.contactNote }}
          .user-profile-dialog-subtitle {{ t('Note') }}

    section.user-profile-dialog-section(v-if="snapshot.businessWorkHours" data-testid="user-profile-dialog-business-hours")
      .user-profile-dialog-row
        span.tgico(aria-hidden="true") {{ getIconContent('clock') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('BusinessHoursProfile') }}
          .user-profile-dialog-subtitle.user-profile-dialog-hours-summary
            span(:class="snapshot.businessWorkHours.isOpenNow ? 'user-profile-dialog-hours-open' : 'user-profile-dialog-hours-closed'") {{ snapshot.businessWorkHours.isOpenNow ? t('BusinessHoursProfileNowOpen') : t('BusinessHoursProfileNowClosed') }}
            span(v-if="snapshot.businessWorkHours.summary") {{ snapshot.businessWorkHours.summary }}
      ul.user-profile-dialog-hours-list
        li.user-profile-dialog-hours-day(v-for="day in snapshot.businessWorkHours.days" :key="day.key")
          span.user-profile-dialog-hours-day-name {{ day.label }}
          span.user-profile-dialog-hours-day-value {{ day.enabled ? day.hours : t('BusinessHoursProfileClose') }}

    section.user-profile-dialog-section(v-if="hasHighlightSection")
      button.user-profile-dialog-row(v-if="snapshot.link" data-testid="user-profile-dialog-link" type="button" @click="runAction('copy', `https://${snapshot.link}`)")
        span.tgico(aria-hidden="true") {{ getIconContent('link') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.link }}
          .user-profile-dialog-subtitle {{ t('SetUrlPlaceholder') }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.user-profile-dialog-row(v-if="snapshot.hasSavedMusic" data-testid="user-profile-dialog-open-saved-music" type="button" @click="runAction('openSavedMusic', snapshot.fullUser?.saved_music)")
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

    section.user-profile-dialog-section(v-if="snapshot.pinnedGifts?.length" data-testid="user-profile-dialog-pinned-gifts")
      h2.user-profile-dialog-section-title {{ t('Profile.PinnedGifts') }}
      .user-profile-dialog-gifts
        button.user-profile-dialog-gift(
          v-for="gift in snapshot.pinnedGifts"
          :key="gift.saved?.msg_id || gift.id"
          type="button"
          :style="giftBackdropStyle(gift)"
          :aria-label="`${t('Gift')} ${gift.id || ''}`"
          @click="runAction('openGift', gift)"
        )
          img.user-profile-dialog-preview-img(
            v-if="giftThumbUrl(gift)"
            :src="giftThumbUrl(gift)"
            alt=""
            decoding="async"
          )
          span.tgico(v-if="!giftThumbUrl(gift)" aria-hidden="true") {{ getIconContent('gift') }}

    section.user-profile-dialog-section(v-if="snapshot.botInfo || snapshot.bot")
      button.user-profile-dialog-row(v-if="snapshot.botInfo?.privacy_policy_url" type="button" @click="runAction('openBotPrivacy', snapshot.botInfo)")
        span.tgico(aria-hidden="true") {{ getIconContent('privacypolicy') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('BotPrivacyPolicy') }}
      button.user-profile-dialog-row(v-if="canLaunchBotApp" type="button" @click="runAction('openBotApp', snapshot.botInfo)")
        span.tgico(aria-hidden="true") {{ getIconContent('bots') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('PeerInfo.AppFooter') }}

    section.user-profile-dialog-section(v-if="snapshot.peerIdDisplay || snapshot.dataCenter")
      button.user-profile-dialog-row(
        v-if="snapshot.peerIdDisplay"
        type="button"
        data-testid="user-profile-dialog-peer-id"
        @click="runAction('copy', snapshot.peerIdDisplay.id)"
      )
        span.user-profile-dialog-icon-text(aria-hidden="true") ID
        .user-profile-dialog-copy
          .user-profile-dialog-title(dir="ltr") {{ snapshot.peerIdDisplay.id }}
          .user-profile-dialog-subtitle {{ t('PeerInfo.Id') }}
      .user-profile-dialog-row(v-if="snapshot.dataCenter" data-testid="user-profile-dialog-data-center")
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
        data-testid="user-profile-dialog-open-stories"
        :aria-label="t('ProfileStories')"
        @click="runAction('openSection', ProfileDialogSection.posts)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('story') }}
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('ProfileStories') }}
          .user-profile-dialog-subtitle {{ entry(ProfileDialogSection.posts).count }}
        span.tgico(aria-hidden="true") {{ getIconContent('next') }}
      .user-profile-dialog-story-previews(v-if="snapshot.stories?.length" data-testid="user-profile-dialog-stories")
        button.user-profile-dialog-story(
          v-for="story in snapshot.stories"
          :key="story.id"
          type="button"
          :class="{'is-unread': story.isUnread}"
          :aria-label="`${t('ProfileStories')} ${story.id}`"
          @click="runAction('openStory', story)"
        )
          img.user-profile-dialog-preview-img(
            v-if="storyThumbUrl(story)"
            :src="storyThumbUrl(story)"
            alt=""
            decoding="async"
          )
          span.tgico(v-if="!storyThumbUrl(story)" aria-hidden="true") {{ getIconContent('story') }}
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
  --profile-avatar-center-y: var(--ds-size-92);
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
  gap: var(--ds-space-1);
  text-align: center;
}

.user-profile-dialog-name-row {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--ds-space-1-5);
  max-width: 100%;
}

.profile-name,
.profile-subtitle {
  overflow: hidden;
  max-width: 100%;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-profile-dialog-rating {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  padding: var(--ds-space-0-5) var(--ds-space-2-5);
  border: 0;
  border-radius: var(--ds-radius-pill);
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-14), transparent);
  font: inherit;
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  cursor: pointer;
}

.user-profile-dialog-rating:hover,
.user-profile-dialog-rating:focus-visible {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-22), transparent);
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
  font-weight: var(--ds-weight-semibold);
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

button.user-profile-dialog-row,
.user-profile-dialog-row-interactive {
  cursor: pointer;
}

button.user-profile-dialog-row:hover,
button.user-profile-dialog-row:focus-visible,
.user-profile-dialog-row-interactive:hover,
.user-profile-dialog-row-interactive:focus-visible {
  background: var(--light-secondary-text-color);
}

.user-profile-dialog-row-multiline {
  align-items: flex-start;
}

.user-profile-dialog-row-multiline .user-profile-dialog-title {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.user-profile-dialog-row-about {
  cursor: default;
}

.user-profile-dialog-icon-text {
  display: inline-grid;
  place-items: center start;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-base);
  font-weight: var(--ds-weight-bold);
  letter-spacing: var(--ds-tracking-normal);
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

.user-profile-dialog-hours-summary {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-2);
}

.user-profile-dialog-hours-open {
  color: var(--primary-color);
  font-weight: var(--ds-weight-semibold);
}

.user-profile-dialog-hours-closed {
  color: var(--danger-color);
  font-weight: var(--ds-weight-semibold);
}

.user-profile-dialog-hours-list {
  display: grid;
  gap: var(--ds-space-1);
  margin: 0;
  padding: 0 var(--ds-space-6) var(--ds-space-2-5) var(--ds-space-16);
  list-style: none;
}

.user-profile-dialog-hours-day {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--ds-space-3);
  font-size: var(--ds-text-md);
}

.user-profile-dialog-hours-day-name {
  color: var(--secondary-text-color);
}

.user-profile-dialog-hours-day-value {
  color: var(--primary-text-color);
  text-align: end;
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
  position: relative;
  display: grid;
  width: var(--ds-space-12);
  height: var(--ds-space-12);
  flex: 0 0 var(--ds-space-12);
  padding: 0;
  overflow: hidden;
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--primary-color);
  background: var(--light-secondary-text-color);
  cursor: pointer;
}

.user-profile-dialog-story.is-unread {
  box-shadow: 0 0 0 var(--ds-space-0-5) var(--surface-color, var(--background-color)), 0 0 0 var(--ds-space-1) var(--primary-color);
}

.user-profile-dialog-preview-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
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
  font-weight: var(--ds-weight-semibold);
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
