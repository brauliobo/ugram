<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsSwitch from '@/vue/common/DsSwitch.vue';
import PeerProfileAvatar from './PeerProfileAvatar.vue';
import ProfileAboutText from './ProfileAboutText.vue';
import ProfileBadges from './ProfileBadges.vue';
import {
  getProfileAboutLabelKey,
  getRecommendedBotName,
  getRecommendedBotPeerId
} from './profilePresentation';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  avatarControllerFactory: {type: Function, required: false}
});

const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const snapshot = ref(props.controller.getSnapshot());
const languageVersion = ref(0);
const moreOpen = ref(false);
const businessHoursExpanded = ref(false);
const moreButton = ref();
const moreMenu = ref();
let unsubscribe;
let unsubscribeLanguage;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function runAction(action, value) {
  moreOpen.value = false;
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

function onNotificationsRowClick(event) {
  if(event.target?.closest?.('.ds-switch')) return;
  runAction('toggleMute', !snapshot.value.muted);
}

function onAboutRowClick(event) {
  if(event.target?.closest?.('a')) return;
  if(window.getSelection?.()?.toString()) return;
  runAction('copy', snapshot.value.about);
}

function onDocumentPointerDown(event) {
  if(moreOpen.value && !moreMenu.value?.contains(event.target) && event.target !== moreButton.value) moreOpen.value = false;
}

function onDocumentKeydown(event) {
  if(event.key === 'Escape' && moreOpen.value) {
    moreOpen.value = false;
    moreButton.value?.focus();
  }
}

// Contextual actions built by buildProfileHeaderActions expose stable hooks such as
// data-profile-action="message", data-profile-action="call", and data-profile-action="more".
const primaryHeaderActions = computed(() => (snapshot.value.headerActions || []).filter((item) => !item.isMore));
const moreHeaderAction = computed(() => (snapshot.value.headerActions || []).find((item) => item.isMore));

const isUnavailable = computed(() => !!(snapshot.value.isDeleted || snapshot.value.unavailable));

const displayName = computed(() => (
  snapshot.value.name || (isUnavailable.value ? t('HiddenName') : '')
));

const displayStatus = computed(() => (
  snapshot.value.status ||
  (snapshot.value.isDeleted ? t('ALongTimeAgo') : (snapshot.value.unavailable ? t('StarGiftUnavailableTitle') : ''))
));

const peerIdText = computed(() => (
  snapshot.value.peerIdDisplay?.displayId || snapshot.value.peerIdDisplay?.id || ''
));

const aboutLabelKey = computed(() => getProfileAboutLabelKey(snapshot.value.peer));

const dcValueLabel = computed(() => {
  const dcId = snapshot.value.peerIdDisplay?.dcId;
  if(!dcId) return '';
  const base = t('PeerInfo.DataCenter', [dcId]);
  const loc = snapshot.value.peerIdDisplay?.dcLocation;
  return loc ? `${base} (${loc})` : base;
});

function retry() {
  void props.controller.refresh();
}

const rootClasses = computed(() => ({
  'has-music': snapshot.value.hasSavedMusic,
  'is-me': snapshot.value.isMe,
  'is-loading': snapshot.value.loading
}));

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  unsubscribeLanguage = i18n.subscribe(() => languageVersion.value++, lifecycle);
  document.addEventListener('pointerdown', onDocumentPointerDown);
  document.addEventListener('keydown', onDocumentKeydown);
  void props.controller.refresh();
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  document.removeEventListener('keydown', onDocumentKeydown);
  unsubscribeLanguage?.();
  unsubscribe?.();
  lifecycle.dispose();
  props.controller.dispose();
});
</script>

<template lang="pug">
.profile-content.profile-content-native(
  data-testid="peer-profile"
  :class="rootClasses"
  :aria-busy="snapshot.loading"
)
  header.profile-header(data-testid="peer-profile-header" :style="snapshot.headerStyle")
    button.profile-avatar-button(
      type="button"
      aria-label="Open profile photo"
      :disabled="isUnavailable"
      @click="runAction('openAvatar')"
    )
      PeerProfileAvatar(
        :controller-factory="avatarControllerFactory"
        :deleted="isUnavailable"
        :middleware="middleware"
        :peer-id="snapshot.peerId"
        :size="136"
      )
    .profile-identity
      .profile-name-row
        h1.profile-name {{ displayName }}
        ProfileBadges(v-if="!isUnavailable" :peer="snapshot.peer" :t="t")
      p.profile-subtitle(v-if="displayStatus") {{ displayStatus }}
      button.profile-rating(v-if="snapshot.fullPeer?.stars_rating" type="button" @click="runAction('rating')")
        span.tgico(aria-hidden="true") {{ getIconContent('star') }}
        span {{ snapshot.fullPeer.stars_rating.level }}
    .profile-header-actions(v-if="!isUnavailable" data-testid="peer-profile-actions")
      button.profile-primary-action(
        v-for="item in primaryHeaderActions"
        :key="item.id"
        type="button"
        :data-profile-action="item.id"
        :disabled="item.disabled"
        @click="runAction(item.action, item.value)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent(item.icon) }}
        span {{ t(item.label) }}
      .profile-more(v-if="moreHeaderAction")
        button.profile-primary-action(
          ref="moreButton"
          type="button"
          data-profile-action="more"
          aria-haspopup="menu"
          :disabled="moreHeaderAction.disabled"
          :aria-expanded="moreOpen"
          @click.stop="moreOpen = !moreOpen"
        )
          span.tgico(aria-hidden="true") {{ getIconContent(moreHeaderAction.icon) }}
          span {{ t(moreHeaderAction.label) }}
        .profile-more-menu(v-if="moreOpen" ref="moreMenu" role="menu" @keydown.esc="moreOpen = false")
          button.profile-more-item(v-for="item in snapshot.moreItems" :key="item.action" type="button" role="menuitem" @click="runAction(item.action)")
            span.tgico(aria-hidden="true") {{ getIconContent(item.icon) }}
            span {{ t(item.label) }}

  section.profile-section.profile-status-card(
    v-if="!snapshot.loading && isUnavailable"
    data-testid="peer-profile-unavailable"
    role="status"
  )
    .profile-row.profile-row-static
      span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('info') }}
      span.profile-row-copy
        strong {{ snapshot.isDeleted ? t('HiddenName') : t('StarGiftUnavailableTitle') }}
        small {{ snapshot.isDeleted ? t('Deleted') : t('ALongTimeAgo') }}

  section.profile-section.profile-error-card(
    v-else-if="!snapshot.loading && snapshot.error"
    data-testid="peer-profile-error"
    role="alert"
  )
    span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('info') }}
    p.profile-error-text {{ t('Error.AnError') }}
    button.profile-retry-button(type="button" data-testid="peer-profile-retry" @click="retry") {{ t('Retry') }}

  .profile-sections(v-else-if="!snapshot.loading")
    section.profile-section.profile-section-overview(v-if="snapshot.phone || snapshot.username || snapshot.location || snapshot.about || snapshot.peerIdDisplay || snapshot.birthday || snapshot.contactNote")
      button.profile-row(v-if="snapshot.phone" type="button" @click="runAction('openPhone')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('phone') }}
        span.profile-row-copy
          strong {{ snapshot.phone }}
          small {{ t('Phone') }}
      .profile-row.profile-row-interactive(
        v-if="snapshot.username"
        role="button"
        tabindex="0"
        @click="runAction('openUsername', snapshot.username)"
        @keydown="activateRow($event, 'openUsername', snapshot.username)"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('username') }}
        span.profile-row-copy
          strong {{ snapshot.username }}
          small {{ t('Username') }}
        button.profile-row-action(type="button" :aria-label="t('QRCode.Title')" @click.stop="runAction('qr')" @keydown="stopRowKeydown")
          span.tgico(aria-hidden="true") {{ getIconContent('qr') }}
      button.profile-row(v-if="snapshot.location" type="button" @click="runAction('location', snapshot.location)")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('location') }}
        span.profile-row-copy
          strong {{ snapshot.location }}
          small {{ t('ChatLocation') }}
      .profile-row.profile-row-multiline.profile-row-about(
        v-if="snapshot.about"
        data-testid="peer-profile-about"
        @click="onAboutRowClick"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('info') }}
        span.profile-row-copy
          ProfileAboutText(:text="snapshot.about" :peer="snapshot.peer" :middleware="middleware")
          small {{ t(aboutLabelKey) }}
      button.profile-row(v-if="snapshot.peerIdDisplay" type="button" data-testid="peer-profile-id" @click="runAction('copyPeerId', peerIdText)")
        span.profile-row-icon.profile-row-icon-text(aria-hidden="true") ID
        span.profile-row-copy
          strong(dir="ltr") {{ peerIdText }}
          small {{ t('PeerInfo.Id') }}
      .profile-row.profile-row-static(v-if="snapshot.peerIdDisplay?.dcId" data-testid="peer-profile-dc")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('data') }}
        span.profile-row-copy
          strong(dir="ltr") {{ dcValueLabel }}
          small Telegram · {{ t('Profile.DataCenter') }}
      button.profile-row(v-if="snapshot.birthday" type="button" data-profile-action="birthday" @click="runAction('birthday', snapshot.birthday)")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('gift') }}
        span.profile-row-copy
          strong {{ snapshot.birthday.label }}
          small {{ t('Birthday') }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('calendar') }}
      button.profile-row.profile-row-multiline(v-if="snapshot.contactNote" type="button" @click="runAction('copy', snapshot.contactNote)")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('note') }}
        span.profile-row-copy
          strong {{ snapshot.contactNote }}
          small {{ t('Note') }}

    section.profile-section.profile-section-business-hours(
      v-if="snapshot.businessWorkHours"
      data-testid="peer-profile-business-hours"
    )
      button.profile-row(
        type="button"
        data-testid="peer-profile-business-hours-toggle"
        :aria-expanded="businessHoursExpanded ? 'true' : 'false'"
        @click="businessHoursExpanded = !businessHoursExpanded"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('clock') }}
        span.profile-row-copy
          strong {{ t('BusinessHoursProfile') }}
          small.profile-hours-summary
            span(:class="snapshot.businessWorkHours.isOpenNow ? 'profile-hours-open' : 'profile-hours-closed'") {{ snapshot.businessWorkHours.isOpenNow ? t('BusinessHoursProfileNowOpen') : t('BusinessHoursProfileNowClosed') }}
            span(v-if="snapshot.businessWorkHours.summary") {{ snapshot.businessWorkHours.summary }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent(businessHoursExpanded ? 'up' : 'down') }}
      ul.profile-hours-list(v-if="businessHoursExpanded" data-testid="peer-profile-business-hours-list")
        li.profile-hours-day(v-for="day in snapshot.businessWorkHours.days" :key="day.key" :class="{'is-today': day.isToday}")
          span.profile-hours-day-name {{ day.label }}
          span.profile-hours-day-value {{ day.enabled ? day.hours : t('BusinessHoursProfileClose') }}

    section.profile-section.profile-section-settings(v-if="!snapshot.isMe")
      .profile-toggle-row(
        data-testid="peer-profile-notifications"
        @click="onNotificationsRowClick"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent(snapshot.muted ? 'mute' : 'unmute') }}
        span.profile-row-copy
          strong {{ t('Notifications') }}
        DsSwitch(
          :checked="!snapshot.muted"
          :aria-label="t('Notifications')"
          test-id="peer-profile-notifications-switch"
          @change="runAction('toggleMute', !$event)"
        )

    section.profile-section.profile-section-shared-media(
      v-if="snapshot.sharedMediaRows.length"
      data-testid="peer-profile-shared-media"
    )
      button.profile-row.profile-row-compact(
        v-for="row in snapshot.sharedMediaRows"
        :key="row.id"
        type="button"
        :data-shared-media-row="row.id"
        @click="runAction('openSharedMedia', row)"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent(row.icon) }}
        span.profile-row-copy
          strong {{ t(row.langKey, [row.count]) }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}

    section.profile-section.profile-section-management(
      v-if="snapshot.chatManagement && (snapshot.chatManagement.canViewMembers || snapshot.chatManagement.canViewAdmins)"
      data-testid="peer-profile-management"
    )
      .profile-row.profile-row-compact.profile-row-interactive(
        v-if="snapshot.chatManagement.canViewMembers"
        role="button"
        tabindex="0"
        data-testid="peer-profile-members"
        @click="runAction('openMembers')"
        @keydown="activateRow($event, 'openMembers')"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('group') }}
        span.profile-row-copy
          strong {{ snapshot.chatManagement.participantsCount > 0 ? t(snapshot.chatManagement.membersLangKey, [snapshot.chatManagement.participantsCount]) : t(snapshot.chatManagement.membersTitleLangKey) }}
        button.profile-row-action(
          v-if="snapshot.chatManagement.canInviteUsers"
          type="button"
          data-testid="peer-profile-add-members"
          :aria-label="t('AddMembers')"
          @click.stop="runAction('addMembers')"
          @keydown="stopRowKeydown"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('adduser') }}
        span.profile-row-action.tgico(v-if="!snapshot.chatManagement.canInviteUsers" aria-hidden="true") {{ getIconContent('next') }}
      button.profile-row.profile-row-compact(
        v-if="snapshot.chatManagement.canViewAdmins"
        type="button"
        data-testid="peer-profile-admins"
        @click="runAction('openAdmins')"
      )
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('admin') }}
        span.profile-row-copy
          strong {{ t('Administrators') }}
        span.profile-row-count(v-if="snapshot.chatManagement.adminsCount") {{ snapshot.chatManagement.adminsCount }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}

    section.profile-section(v-if="snapshot.link || snapshot.personalChannel || snapshot.hasSavedMusic || snapshot.stories.length || snapshot.postsCount")
      button.profile-row(v-if="snapshot.link" type="button" @click="runAction('openLink')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('link') }}
        span.profile-row-copy
          strong {{ snapshot.link }}
          small {{ snapshot.usernames.length > 1 ? `${t('UsernameAlso')}: ${snapshot.usernames.slice(1).join(', ')}` : t('SetUrlPlaceholder') }}
      button.profile-row(v-if="snapshot.hasSavedMusic" type="button" data-profile-action="saved-music" @click="runAction('openSavedMusic')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('music') }}
        span.profile-row-copy
          strong {{ snapshot.music?.label || t('SavedMusic') }}
          small {{ t('SavedMusic') }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.profile-row(v-if="snapshot.personalChannel" type="button" @click="runAction('openPersonalChannel', snapshot.personalChannel)")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('channel') }}
        span.profile-row-copy
          strong {{ snapshot.personalChannel.title }}
          small {{ t('AccDescrChannel') }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}
      button.profile-row(v-if="snapshot.stories.length || snapshot.postsCount" type="button" @click="runAction(snapshot.stories.length ? 'openStories' : 'openPosts')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('story') }}
        span.profile-row-copy
          strong {{ t('ProfileStories') }}
          small {{ snapshot.postsCount }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}
      .profile-story-previews(v-if="snapshot.stories.length" data-testid="peer-profile-stories")
        button.profile-story-preview(v-for="story in snapshot.stories" :key="story.id" type="button" :class="{unread: story.isUnread}" :aria-label="`${t('ProfileStories')} ${story.id}`" @click="runAction('openStory', story)")
          span.tgico(aria-hidden="true") {{ getIconContent('story') }}

    section.profile-section.profile-section-navigation(v-if="snapshot.commonGroupsCount")
      button.profile-row(type="button" @click="runAction('openGroups')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('group') }}
        span.profile-row-copy
          strong {{ t('CommonGroups', [snapshot.commonGroupsCount]) }}
          small {{ snapshot.commonGroupsCount }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}

    section.profile-section.profile-section-gifts(v-if="snapshot.pinnedGifts.length" data-testid="peer-profile-pinned-gifts")
      h2.profile-section-title {{ t('Profile.PinnedGifts') }}
      .profile-pinned-gifts
        button.profile-pinned-gift(v-for="gift in snapshot.pinnedGifts" :key="gift.saved?.msg_id || gift.id" type="button" :aria-label="`${t('Gift')} ${gift.id || ''}`" @click="runAction('openGift', gift)")
          span.tgico(aria-hidden="true") {{ getIconContent('gift') }}

    section.profile-section.profile-section-bot(v-if="snapshot.botInfo || snapshot.bot")
      button.profile-row(v-if="snapshot.botInfo?.privacy_policy_url" type="button" @click="runAction('openBotPrivacy', snapshot.botInfo)")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('privacypolicy') }}
        span.profile-row-copy
          strong {{ t('BotPrivacyPolicy') }}
      button.profile-row(v-if="snapshot.botInfo?.menu_button" type="button" @click="runAction('openBotApp')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('bots') }}
        span.profile-row-copy
          strong {{ t('PeerInfo.AppFooter') }}
      button.profile-row(v-if="snapshot.bot" type="button" @click="runAction('report')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('flag') }}
        span.profile-row-copy
          strong {{ t('ReportChat') }}

    section.profile-section.profile-section-recommended-bots(v-if="snapshot.recommendedBots.length" data-testid="peer-profile-recommended-bots")
      h2.profile-section-title {{ t('FilterAllBots') }}
      button.profile-community-row(v-for="bot in snapshot.recommendedBots" :key="bot.id" type="button" @click="runAction('openRecommendedBot', getRecommendedBotPeerId(bot))")
        PeerProfileAvatar(:middleware="middleware" :peer-id="getRecommendedBotPeerId(bot)" :size="48")
        span.profile-row-copy
          strong {{ getRecommendedBotName(bot, t('FilterAllBots')) }}
          small(v-if="bot.username") @{{ bot.username }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}

    section.profile-section.profile-section-community(v-if="snapshot.linkedCommunity" data-testid="peer-profile-linked-community")
      button.profile-community-row(type="button" @click="runAction('openCommunity', snapshot.linkedCommunity)")
        PeerProfileAvatar(:middleware="middleware" :peer-id="snapshot.linkedCommunity.peerId" :size="48")
        span.profile-row-copy
          strong {{ snapshot.linkedCommunity.title }}
          small {{ snapshot.linkedCommunity.count || t('Community.Title') }}
        span.profile-row-action.tgico(aria-hidden="true") {{ getIconContent('next') }}

    section.profile-section.profile-section-danger(v-if="snapshot.capabilities.block || snapshot.capabilities.unblock || snapshot.chatManagement?.canLeave")
      button.profile-danger-row(v-if="snapshot.capabilities.block || snapshot.capabilities.unblock" type="button" @click="runAction(snapshot.capabilities.block ? 'block' : 'unblock')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent(snapshot.capabilities.block ? 'lock' : 'lockoff') }}
        span {{ t(snapshot.capabilities.block ? 'BlockUser' : 'Unblock') }}
      button.profile-danger-row(v-if="snapshot.chatManagement?.canLeave" type="button" data-testid="peer-profile-leave" @click="runAction('leaveChat')")
        span.profile-row-icon.tgico(aria-hidden="true") {{ getIconContent('logout') }}
        span {{ t(snapshot.chatManagement.leaveLangKey) }}

  .profile-empty(v-if="!snapshot.loading && !snapshot.name && !isUnavailable && !snapshot.error") {{ t('Profile.Info.User') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.profile-content-native {
  box-sizing: border-box;
  width: 100%;
  padding: 0 var(--ds-space-3) var(--ds-space-5);
  color: var(--primary-text-color);
  background: var(--background-color);
}

.profile-header {
  display: grid;
  justify-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-6) var(--ds-space-3) var(--ds-space-4-5);
  border-radius: 0 0 var(--ds-radius-xl) var(--ds-radius-xl);
  --profile-avatar-center-y: var(--ds-size-92);
  background: linear-gradient(160deg, var(--surface-color, var(--ds-viewer-surface-card)), var(--background-color));
}

.profile-avatar-button {
  display: block;
  width: var(--ds-size-136);
  height: var(--ds-size-136);
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-round);
  background: transparent;
  cursor: pointer;
}

.profile-identity {
  display: grid;
  justify-items: center;
  min-width: 0;
}

.profile-name-row {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--ds-space-1-5);
  max-width: 100%;
}

.profile-name {
  max-width: 100%;
  margin: 0;
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-bold);
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;
}

.profile-subtitle {
  margin: var(--ds-space-0-5) 0 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: 1.35;
}

.profile-rating {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  padding: var(--ds-space-0-5) var(--ds-space-2);
  border: 0;
  border-radius: var(--ds-radius-pill);
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-14), transparent);
  cursor: pointer;
}

.profile-header-actions {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  width: min(100%, var(--ds-size-520));
  gap: var(--ds-space-2);
  margin-top: var(--ds-space-1);
}

.profile-primary-action {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: var(--ds-space-1);
  min-width: 0;
  min-height: var(--ds-space-16);
  padding: var(--ds-space-2) var(--ds-space-1);
  border: 0;
  border-radius: var(--ds-radius-md-lg);
  color: var(--primary-text-color);
  background: var(--surface-color, var(--ds-profile-surface-90));
  font: inherit;
  font-size: var(--ds-text-sm);
  line-height: 1.25;
  cursor: pointer;
}

.profile-primary-action span:not(.tgico) {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-primary-action:disabled {
  opacity: .45;
  cursor: default;
}

.profile-primary-action .tgico {
  font-size: var(--ds-text-2xl);
}

.profile-more {
  position: relative;
  min-width: 0;
}

.profile-more-menu {
  position: absolute;
  z-index: 5;
  top: calc(100% + var(--ds-space-1-5));
  right: 0;
  min-width: var(--ds-size-192);
  padding: var(--ds-space-1-5);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color, var(--ds-viewer-surface-elevated));
  box-shadow: 0 var(--ds-space-3) var(--ds-space-7-5) var(--ds-black-30);
}

.profile-more-item {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  width: 100%;
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-md);
  color: var(--primary-text-color);
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.profile-more-item:hover,
.profile-more-item:focus-visible,
.profile-row:hover,
.profile-row:focus-visible,
.profile-toggle-row:hover,
.profile-community-row:hover,
.profile-community-row:focus-visible,
.profile-danger-row:hover,
.profile-danger-row:focus-visible {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-14), transparent);
  outline: none;
}

.profile-sections {
  display: grid;
  gap: var(--ds-space-2-5);
  padding-top: var(--ds-space-2-5);
}

.profile-section {
  overflow: hidden;
  border-radius: var(--ds-radius-lg-xl);
  background: var(--surface-color, var(--ds-profile-surface-86));
}

.profile-row,
.profile-community-row,
.profile-toggle-row,
.profile-danger-row {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  width: 100%;
  min-height: var(--ds-space-15-5);
  padding: var(--ds-space-2-5) var(--ds-space-3-5);
  border: 0;
  border-bottom: var(--ds-border-width-hairline) solid color-mix(in srgb, var(--secondary-text-color) var(--ds-pct-12), transparent);
  color: var(--primary-text-color);
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.profile-row-compact {
  min-height: var(--ds-space-12-5);
}

.profile-row:last-child,
.profile-community-row:last-child,
.profile-toggle-row:last-child,
.profile-danger-row:last-child {
  border-bottom: 0;
}

.profile-row-multiline {
  align-items: flex-start;
}

.profile-row-multiline .profile-row-copy strong {
  white-space: pre-wrap;
}

.profile-row-about {
  cursor: default;
}

.profile-row-about:hover {
  background: transparent;
}

.profile-row-interactive {
  cursor: pointer;
}

.profile-row-icon {
  display: grid;
  place-items: center;
  flex: 0 0 var(--ds-space-6);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-2xl);
}

.profile-row-icon-text {
  font-size: var(--ds-text-base);
  font-weight: var(--ds-weight-bold);
  letter-spacing: var(--ds-tracking-normal);
}

.profile-row-count {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
}

.profile-row-copy {
  display: grid;
  min-width: 0;
  gap: var(--ds-space-0-5);
  flex: 1 1 auto;
}

.profile-row-copy strong,
.profile-row-copy small {
  overflow-wrap: anywhere;
}

.profile-row-copy strong {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: 1.35;
}

.profile-row-copy small {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: 1.3;
}

.profile-row-action {
  display: grid;
  place-items: center;
  flex: 0 0 var(--ds-space-6);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-2xl);
}

.profile-row-action[type='button'] {
  padding: var(--ds-space-1);
  border: 0;
  background: transparent;
  color: var(--primary-color);
  cursor: pointer;
}

.profile-section-title {
  margin: 0;
  padding: var(--ds-space-3-5) var(--ds-space-3-5) var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-base);
  font-weight: var(--ds-weight-semibold);
  letter-spacing: var(--ds-tracking-wide);
  text-transform: uppercase;
}

.profile-pinned-gifts,
.profile-story-previews {
  position: static;
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-3) var(--ds-space-3-5) var(--ds-space-3-5);
}

.profile-pinned-gift,
.profile-story-preview {
  position: static;
  display: grid;
  place-items: center;
  width: var(--ds-space-12);
  height: var(--ds-space-12);
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--primary-text-color);
  background: var(--primary-color);
  box-shadow: 0 0 0 var(--ds-space-0-75) color-mix(in srgb, var(--primary-color) var(--ds-pct-22), transparent);
  animation: none;
  cursor: pointer;
}

.profile-story-preview {
  color: var(--primary-color);
  background: var(--background-color);
  box-shadow: 0 0 0 var(--ds-space-0-75) var(--primary-color);
}

.profile-story-preview.unread {
  box-shadow: 0 0 0 var(--ds-space-0-75) var(--primary-color), 0 0 0 var(--ds-space-1-5) var(--background-color);
}

.profile-community-row {
  min-height: var(--ds-size-72);
}

.profile-community-row .profile-avatar {
  width: var(--ds-space-12);
  height: var(--ds-space-12);
  --profile-avatar-size: var(--ds-space-12);
}

.profile-toggle-row {
  cursor: pointer;
}

.profile-hours-summary {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-2);
}

.profile-hours-open {
  color: var(--primary-color);
  font-weight: var(--ds-weight-semibold);
}

.profile-hours-closed {
  color: var(--danger-color, var(--ds-color-red-profile));
  font-weight: var(--ds-weight-semibold);
}

.profile-hours-list {
  display: grid;
  gap: var(--ds-space-1-5);
  margin: 0;
  padding: var(--ds-space-1-5) var(--ds-space-3-5) var(--ds-space-3-5) var(--ds-space-12-5);
  list-style: none;
}

.profile-hours-day {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-3);
  font-size: var(--ds-text-md);
  line-height: 1.35;
}

.profile-hours-day.is-today .profile-hours-day-name,
.profile-hours-day.is-today .profile-hours-day-value {
  color: var(--primary-text-color);
  font-weight: var(--ds-weight-semibold);
}

.profile-hours-day-name {
  color: var(--secondary-text-color);
}

.profile-hours-day-value {
  color: var(--primary-text-color);
  text-align: end;
}

.profile-danger-row {
  min-height: var(--ds-space-14-5);
  color: var(--danger-color, var(--ds-color-red-profile));
}

.profile-danger-row .profile-row-icon {
  color: inherit;
}

.profile-avatar-button:disabled {
  cursor: default;
}

.profile-status-card,
.profile-error-card {
  margin-top: var(--ds-space-2-5);
}

.profile-row-static {
  cursor: default;
}

.profile-row-static:hover {
  background: transparent;
}

.profile-error-card {
  display: grid;
  justify-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-5) var(--ds-space-4);
  text-align: center;
}

.profile-error-text {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: 1.35;
}

.profile-retry-button {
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

.profile-retry-button:hover,
.profile-retry-button:focus-visible {
  background: color-mix(in srgb, var(--primary-color) var(--ds-pct-22), transparent);
}

.profile-empty {
  padding: var(--ds-space-8) var(--ds-space-3);
  color: var(--secondary-text-color);
  text-align: center;
}

@media (max-width: bp.$mobile-md) {
  .profile-content-native {
    padding-inline: var(--ds-space-2);
  }

  .profile-header {
    padding-top: var(--ds-space-4-5);
  }

  .profile-avatar-button {
    width: var(--ds-size-112);
    height: var(--ds-size-112);
  }

  .profile-header-actions {
    gap: var(--ds-space-1);
  }

  .profile-primary-action {
    min-height: var(--ds-space-14-5);
    font-size: var(--ds-text-xs);
  }

  .profile-row {
    min-height: var(--ds-space-14-5);
    padding-inline: var(--ds-space-3);
  }
}
</style>
