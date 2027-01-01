<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getUserProfileDialogMoreActions} from '@components/profile/userProfileDialogController';
import {ProfileDialogSection} from '@components/profile/userProfileDialogModel';
import {rgbIntToHex} from '@helpers/color';
import getPreviewURLFromThumb from '@helpers/getPreviewURLFromThumb';
import appDownloadManager from '@lib/appDownloadManager';
import ActionMenu from '@/vue/common/buttons/ActionMenu.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import PeerProfileAvatar from './PeerProfileAvatar.vue';
import ProfileAboutText from './ProfileAboutText.vue';
import ProfileBadges from './ProfileBadges.vue';
import backend from '@backend';
import {MediaKind, PhotoSizeKind} from '@backend/model';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  t: {type: Function, required: true}
});

const snapshot = ref(props.controller.getSnapshot());
const moreButton = ref();
const menuOpen = ref(false);
const previewUrls = ref({});
let unsubscribe;
let previewGeneration = 0;
const resolvedPreviewKeys = new Set();

const moreActions = computed(() => getUserProfileDialogMoreActions()
  .filter((item) => snapshot.value.capabilities[item.capability]));

const moreMenuItems = computed(() => moreActions.value.map((item) => ({
  key: item.action,
  action: item.action,
  icon: item.icon,
  label: props.t(item.text)
})));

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
  backend.model.peer.botProfile(snapshot.value.botInfo)?.menuButton ||
  snapshot.value.botInfo?.main_app ||
  backend.model.peer.isBotHasMainApp(snapshot.value.user)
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
  return `gift:${backend.model.gift.savedDetails(gift?.saved)?.messageId || gift?.id}`;
}

function storyThumbUrl(story) {
  return previewUrls.value[storyKey(story)];
}

function giftThumbUrl(gift) {
  return previewUrls.value[giftKey(gift)];
}

function giftBackdropStyle(gift) {
  const backdrop = gift?.collectibleAttributes?.backdrop;
  const colors = backend.model.gift.backdropColors(backdrop);
  if(!colors || colors.center === undefined || colors.edge === undefined) {
    return undefined;
  }
  return {
    background: `radial-gradient(circle at center, ${rgbIntToHex(colors.center)}, ${rgbIntToHex(colors.edge)})`
  };
}

function pickPreviewThumb(sizes) {
  if(!Array.isArray(sizes) || !sizes.length) return {};
  const stripped = sizes.find((size) => backend.model.media.photoSizeKind(size) === PhotoSizeKind.STRIPPED && size.bytes?.length);
  const full = sizes.find((size) => {
    const kind = backend.model.media.photoSizeKind(size);
    return (kind === PhotoSizeKind.SIZE || kind === PhotoSizeKind.PROGRESSIVE) && size.type;
  });
  return {full, stripped};
}

function resolveStoryMediaTarget(story) {
  const media = story?.media;
  const kind = backend.model.media.kind(media);
  if(kind === MediaKind.PHOTO && media.photo) {
    return {isSticker: false, media: media.photo, sizes: media.photo.sizes};
  }
  if(kind === MediaKind.DOCUMENT && media.document) {
    return {isSticker: false, media: media.document, sizes: media.document.thumbs};
  }
  return undefined;
}

function resolveGiftMediaTarget(gift) {
  const doc = gift?.sticker || gift?.collectibleAttributes?.model?.document || gift?.raw?.sticker;
  if(!doc) return undefined;
  return {isSticker: true, media: doc, sizes: doc.thumbs};
}

function refreshMediaPreviews() {
  const generation = ++previewGeneration;
  const nextTargets = new Map();
  for(const story of snapshot.value.stories || []) {
    nextTargets.set(storyKey(story), resolveStoryMediaTarget(story));
  }
  for(const gift of snapshot.value.pinnedGifts || []) {
    nextTargets.set(giftKey(gift), resolveGiftMediaTarget(gift));
  }

  const current = previewUrls.value;
  const retained = {};
  let removedAny = false;
  for(const key of Object.keys(current)) {
    if(nextTargets.has(key)) {
      retained[key] = current[key];
    } else {
      resolvedPreviewKeys.delete(key);
      removedAny = true;
    }
  }
  if(removedAny) {
    previewUrls.value = retained;
  }

  const syncUpdates = {};
  let hasSyncUpdates = false;
  const asyncPromises = [];
  for(const [key, target] of nextTargets) {
    if(resolvedPreviewKeys.has(key) && retained[key]) continue;
    if(!target?.media) continue;
    const {full, stripped} = pickPreviewThumb(target.sizes);
    const hasFullDownload = Boolean(full && target.media.id && typeof appDownloadManager?.downloadMediaURL === 'function');
    if(!retained[key] && stripped) {
      try {
        const strippedUrl = getPreviewURLFromThumb(target.media, stripped, target.isSticker);
        if(strippedUrl) {
          syncUpdates[key] = strippedUrl;
          hasSyncUpdates = true;
          if(!hasFullDownload) resolvedPreviewKeys.add(key);
        }
      } catch{
        // Ignore malformed stripped thumb bytes.
      }
    }
    if(hasFullDownload) {
      asyncPromises.push(
        Promise.resolve(appDownloadManager.downloadMediaURL({media: target.media, thumb: full}))
          .then((url) => (url ? [key, url] : undefined))
          .catch(() => undefined)
      );
    }
  }

  if(hasSyncUpdates) {
    previewUrls.value = {...previewUrls.value, ...syncUpdates};
  }
  if(asyncPromises.length) {
    void Promise.all(asyncPromises).then((entries) => {
      if(generation !== previewGeneration) return;
      const resolved = {};
      let hasResolved = false;
      for(const entry of entries) {
        if(entry) {
          resolved[entry[0]] = entry[1];
          resolvedPreviewKeys.add(entry[0]);
          hasResolved = true;
        }
      }
      if(hasResolved) {
        previewUrls.value = {...previewUrls.value, ...resolved};
      }
    });
  }
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function closeMenu({restoreFocus = false} = {}) {
  if(!menuOpen.value) return;
  menuOpen.value = false;
  if(restoreFocus) nextTick(() => (moreButton.value?.$el || moreButton.value)?.focus?.());
}

function onMoreMenuSelect(item) {
  runAction(item.action);
}

watch(
  () => [snapshot.value.stories, snapshot.value.pinnedGifts],
  () => refreshMediaPreviews()
);

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  void props.controller.refresh();
  refreshMediaPreviews();
});

onBeforeUnmount(() => {
  previewGeneration++;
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
      Button.user-profile-dialog-rating(
        v-if="snapshot.starsRating"
        variant="subtle"
        size="xs"
        icon="star"
        icon-size="sm"
        test-id="user-profile-dialog-rating"
        @click="runAction('rating', {user: snapshot.user, userFull: snapshot.fullUser})"
      ) {{ snapshot.starsRating.level }}

  .user-profile-dialog-actions(v-if="!isUnavailable" data-testid="profile-primary-actions")
    Button.user-profile-dialog-action(
      variant="subtle"
      size="md"
      icon="message"
      icon-size="xl"
      :disabled="!snapshot.capabilities.message"
      :aria-label="t('Message')"
      @click="runAction('message')"
    ) {{ t('Message') }}
    Button.user-profile-dialog-action(
      variant="subtle"
      size="md"
      :icon="snapshot.muted ? 'unmute' : 'mute'"
      icon-size="xl"
      :disabled="!!snapshot.error"
      :aria-label="snapshot.muted ? t('ChatList.Context.Unmute') : t('ChatList.Context.Mute')"
      @click="runAction('toggleMute', !snapshot.muted)"
    ) {{ snapshot.muted ? t('ChatList.Context.Unmute') : t('ChatList.Context.Mute') }}
    Button.user-profile-dialog-action(
      variant="subtle"
      size="md"
      icon="phone"
      icon-size="xl"
      :disabled="!snapshot.capabilities.call"
      :aria-label="t('Call')"
      @click="runAction('call')"
    ) {{ t('Call') }}
    .user-profile-dialog-more
      Button.user-profile-dialog-action(
        ref="moreButton"
        variant="subtle"
        size="md"
        icon="more"
        icon-size="xl"
        aria-haspopup="menu"
        :disabled="!moreActions.length"
        :aria-expanded="menuOpen"
        :aria-label="t('More')"
        @click.stop="toggleMenu"
      ) {{ t('More') }}
      ActionMenu(
        :open="menuOpen"
        :items="moreMenuItems"
        align="end"
        position="bottom"
        @select="onMoreMenuSelect"
        @close="closeMenu()"
      )

  .user-profile-dialog-loading(v-if="snapshot.loading" data-testid="profile-sections-loading")
    .user-profile-dialog-loading-line
    .user-profile-dialog-loading-line
  section.user-profile-dialog-section.user-profile-dialog-notice(
    v-else-if="isUnavailable"
    data-testid="profile-unavailable-notice"
    role="status"
  )
    .user-profile-dialog-row
      Icon(name="info")
      .user-profile-dialog-copy
        .user-profile-dialog-title {{ snapshot.isDeleted ? t('HiddenName') : t('StarGiftUnavailableTitle') }}
        .user-profile-dialog-subtitle {{ snapshot.isDeleted ? t('Deleted') : t('ALongTimeAgo') }}
  section.user-profile-dialog-section(v-else-if="snapshot.error")
    StateBlock(
      kind="error"
      icon="info"
      :message="t('Error.AnError')"
      :action-label="t('Retry')"
      action-test-id="profile-retry-button"
      test-id="profile-load-error"
      compact
      @action="retry"
    )
  template(v-else-if="!snapshot.loading && !isUnavailable && !snapshot.error")
    section.user-profile-dialog-section(v-if="hasBasicInfo")
      Button.user-profile-dialog-row(v-if="snapshot.phone" variant="subtle" size="md" full-width test-id="user-profile-dialog-phone" @click="runAction('copy', snapshot.phone)")
        Icon(name="phone")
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
        Icon(name="username")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.username }}
          .user-profile-dialog-subtitle {{ t('Username') }}
        Button.user-profile-dialog-trailing-action(variant="subtle" size="md" icon="qr" icon-size="lg" icon-only :aria-label="t('QRCode.Title')" @click.stop="runAction('qr')" @keydown="stopRowKeydown")
      Button.user-profile-dialog-row(v-if="snapshot.location" variant="subtle" size="md" full-width test-id="user-profile-dialog-location" @click="runAction('copy', snapshot.location)")
        Icon(name="location")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.location }}
          .user-profile-dialog-subtitle {{ t('ChatLocation') }}
      .user-profile-dialog-row.user-profile-dialog-row-multiline.user-profile-dialog-row-about(
        v-if="snapshot.about"
        data-testid="user-profile-dialog-about"
        @click="onAboutRowClick"
      )
        Icon(name="info")
        .user-profile-dialog-copy
          ProfileAboutText(:text="snapshot.about" :peer="snapshot.user" :middleware="middleware")
          .user-profile-dialog-subtitle {{ t('UserBio') }}
      Button.user-profile-dialog-row(v-if="snapshot.birthday" variant="subtle" size="md" full-width data-profile-action="birthday" :aria-label="snapshot.birthday.label" @click="runAction('birthday', snapshot.birthday)")
        Icon(name="gift")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.birthday.label }}
          .user-profile-dialog-subtitle {{ t('Birthday') }}
        Icon(name="calendar")
      Button.user-profile-dialog-row.user-profile-dialog-row-multiline(v-if="snapshot.contactNote" variant="subtle" size="md" full-width test-id="user-profile-dialog-contact-note" @click="runAction('copy', snapshot.contactNote)")
        Icon(name="note")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.contactNote }}
          .user-profile-dialog-subtitle {{ t('Note') }}

    section.user-profile-dialog-section(v-if="snapshot.businessWorkHours" data-testid="user-profile-dialog-business-hours")
      .user-profile-dialog-row
        Icon(name="clock")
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
      Button.user-profile-dialog-row(v-if="snapshot.link" variant="subtle" size="md" full-width test-id="user-profile-dialog-link" @click="runAction('copy', `https://${snapshot.link}`)")
        Icon(name="link")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.link }}
          .user-profile-dialog-subtitle {{ t('SetUrlPlaceholder') }}
        Icon(name="next")
      Button.user-profile-dialog-row(v-if="snapshot.hasSavedMusic" variant="subtle" size="md" full-width test-id="user-profile-dialog-open-saved-music" @click="runAction('openSavedMusic', backend.model.peer.savedMusic(snapshot.fullUser))")
        Icon(name="note")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.music?.label || t('SavedMusic') }}
          .user-profile-dialog-subtitle {{ t('SavedMusic') }}
        Icon(name="next")
      Button.user-profile-dialog-row(v-if="snapshot.personalChannel" variant="subtle" size="md" full-width @click="runAction('openPersonalChannel', snapshot.personalChannel)")
        Icon(name="channel")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.personalChannel.title }}
          .user-profile-dialog-subtitle {{ t('AccDescrChannel') }}
        Icon(name="next")

    section.user-profile-dialog-section(v-if="snapshot.pinnedGifts?.length" data-testid="user-profile-dialog-pinned-gifts")
      SectionHeader(variant="muted" uppercase :title="t('Profile.PinnedGifts')")
      .user-profile-dialog-gifts
        button.user-profile-dialog-gift(
          v-for="gift in snapshot.pinnedGifts"
          :key="backend.model.gift.savedDetails(gift.saved)?.messageId || gift.id"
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
          Icon(v-if="!giftThumbUrl(gift)" name="gift")

    section.user-profile-dialog-section(v-if="snapshot.botInfo || snapshot.bot")
      Button.user-profile-dialog-row(v-if="backend.model.peer.botProfile(snapshot.botInfo)?.privacyPolicyUrl" variant="subtle" size="md" full-width @click="runAction('openBotPrivacy', snapshot.botInfo)")
        Icon(name="privacypolicy")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('BotPrivacyPolicy') }}
      Button.user-profile-dialog-row(v-if="canLaunchBotApp" variant="subtle" size="md" full-width @click="runAction('openBotApp', snapshot.botInfo)")
        Icon(name="bots")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('PeerInfo.AppFooter') }}

    section.user-profile-dialog-section(v-if="snapshot.peerIdDisplay || snapshot.dataCenter")
      Button.user-profile-dialog-row(v-if="snapshot.peerIdDisplay" variant="subtle" size="md" full-width test-id="user-profile-dialog-peer-id" @click="runAction('copy', snapshot.peerIdDisplay.id)")
        span.user-profile-dialog-icon-text(aria-hidden="true") ID
        .user-profile-dialog-copy
          .user-profile-dialog-title(dir="ltr") {{ snapshot.peerIdDisplay.id }}
          .user-profile-dialog-subtitle {{ t('PeerInfo.Id') }}
      .user-profile-dialog-row(v-if="snapshot.dataCenter" data-testid="user-profile-dialog-data-center")
        Icon(name="info")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('Profile.DataCenterValue', [snapshot.dataCenter]) }}
          .user-profile-dialog-subtitle {{ t('Profile.DataCenter') }}

    section.user-profile-dialog-section(v-if="hasNavigationSection")
      Button.user-profile-dialog-row.user-profile-dialog-dedicated(v-if="snapshot.capabilities.addContact" variant="subtle" size="md" full-width :aria-label="t('AddContact')" @click="runAction('addContact')")
        Icon(name="adduser")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('AddContact') }}
      Button.user-profile-dialog-row(v-if="entry(ProfileDialogSection.posts)?.visible" variant="subtle" size="md" full-width test-id="user-profile-dialog-open-stories" :aria-label="t('ProfileStories')" @click="runAction('openSection', ProfileDialogSection.posts)")
        Icon(name="story")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('ProfileStories') }}
          .user-profile-dialog-subtitle {{ entry(ProfileDialogSection.posts).count }}
        Icon(name="next")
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
          Icon(v-if="!storyThumbUrl(story)" name="story")
      Button.user-profile-dialog-row(v-if="entry(ProfileDialogSection.sharedMedia)?.visible" variant="subtle" size="md" full-width :aria-label="t('PeerInfo.SharedMedia')" @click="runAction('openSection', ProfileDialogSection.sharedMedia)")
        Icon(name="image")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('PeerInfo.SharedMedia') }}
          .user-profile-dialog-subtitle {{ t('Profile.ItemsCount', [entry(ProfileDialogSection.sharedMedia).count]) }}
        Icon(name="next")
      Button.user-profile-dialog-row(v-if="entry(ProfileDialogSection.commonGroups)?.visible" variant="subtle" size="md" full-width :aria-label="t('CommonGroups', [entry(ProfileDialogSection.commonGroups).count])" @click="runAction('openSection', ProfileDialogSection.commonGroups)")
        Icon(name="group")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ t('CommonGroups', [entry(ProfileDialogSection.commonGroups).count]) }}
        Icon(name="next")

    section.user-profile-dialog-section(v-if="snapshot.capabilities.block || snapshot.capabilities.unblock")
      Button.user-profile-dialog-row.user-profile-dialog-danger(variant="danger" size="md" full-width :aria-label="snapshot.capabilities.block ? t('BlockUser') : t('Unblock')" @click="runAction(snapshot.capabilities.block ? 'block' : 'unblock')")
        Icon(:name="snapshot.capabilities.block ? 'lock' : 'lockoff'")
        .user-profile-dialog-copy
          .user-profile-dialog-title {{ snapshot.capabilities.block ? t('BlockUser') : t('Unblock') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
@use './profileSurface' as profile;
.user-profile-dialog-content {
  width: 100%;
  min-width: 0;
}

.user-profile-dialog-header {
  @include profile.profile-header-hero(
    var(--ds-space-3-5),
    var(--ds-space-7) var(--ds-space-6) var(--ds-space-4)
  );
  --profile-avatar-center-y: var(--ds-size-88);
  background: var(--surface-color, var(--background-color));
}

.user-profile-dialog-avatar {
  @include profile.profile-avatar-trigger(var(--ds-size-120));
}

.user-profile-dialog-identity {
  @include profile.profile-identity-stack(var(--ds-space-1));
}

.user-profile-dialog-name-row {
  @include profile.profile-name-row();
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
  @include profile.profile-rating-pill(var(--ds-space-2-5));
  font-size: var(--ds-text-md);
}

.user-profile-dialog-actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ds-space-3);
  padding: var(--ds-space-1) var(--ds-space-6) var(--ds-space-5);
  background: var(--surface-color, var(--background-color));
}

.user-profile-dialog-action.ds-button {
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

.user-profile-dialog-action.ds-button:disabled {
  cursor: default;
  opacity: var(--ds-opacity-disabled);
}

.user-profile-dialog-action.ds-button:not(:disabled):hover,
.user-profile-dialog-action.ds-button:not(:disabled):focus-visible {
  background: var(--light-secondary-text-color);
}

.user-profile-dialog-action .tgico {
  font-size: var(--ds-text-3xl);
}

.user-profile-dialog-action :deep(.ds-button__label) {
  display: block;
  overflow: hidden;
  width: 100%;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-profile-dialog-more {
  position: relative;
}

.user-profile-dialog-section {
  margin: var(--ds-space-2-5) 0;
  padding: var(--ds-space-2) 0;
  border-radius: var(--border-radius-big);
  background: var(--surface-color, var(--background-color));
}

.user-profile-dialog-row,
.user-profile-dialog-row.ds-button {
  display: grid;
  grid-template-columns: var(--ds-space-10) minmax(0, 1fr) auto;
  align-items: center;
  justify-content: stretch;
  width: 100%;
  min-height: var(--ds-space-15);
  padding: var(--ds-space-2-5) var(--ds-space-6);
  border: 0;
  border-radius: 0;
  color: inherit;
  font-weight: inherit;
  white-space: normal;
  text-align: start;
  background: transparent;
}

.user-profile-dialog-row :deep(.ds-button__label) {
  display: contents;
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
  @include profile.profile-hours-summary();
}

.user-profile-dialog-hours-open {
  @include profile.profile-hours-status(var(--primary-color));
}

.user-profile-dialog-hours-closed {
  @include profile.profile-hours-status(var(--danger-color));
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

.user-profile-dialog-dedicated.ds-button {
  color: var(--primary-color);
}

.user-profile-dialog-danger.ds-button {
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
