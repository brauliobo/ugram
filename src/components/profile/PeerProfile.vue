<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import ActionMenu from '@/vue/common/buttons/ActionMenu.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import BotPreviews from './BotPreviews.vue';
import PeerProfileAvatar from './PeerProfileAvatar.vue';
import ProfileAboutText from './ProfileAboutText.vue';
import ProfileBadges from './ProfileBadges.vue';
import backend from '@backend';
import {
  getProfileAboutLabelKey,
  getRecommendedBotName,
  getRecommendedBotPeerId
} from './profilePresentation';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  inModal: {type: Boolean, default: false}
});

const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const snapshot = ref(props.controller.getSnapshot());
const languageVersion = ref(0);
const moreOpen = ref(false);
const businessHoursExpanded = ref(false);
const moreButton = ref();
let unsubscribe;
let unsubscribeLanguage;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const editPreviews = computed(() => backend.model.peer.isBotCanEdit(snapshot.value.peer) &&
  backend.model.peer.isBotHasMainApp(snapshot.value.peer));

function openPreviews() {
  createVuePopup({
    titleLangKey: 'BotPreviews.Title',
    closable: true,
    showAvatar: false,
    testId: 'bot-previews',
    bodyComponent: BotPreviews,
    bodyProps: {botId: snapshot.value.peerId.toUserId(), editable: editPreviews.value}
  }).show();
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

function closeMoreMenu() {
  moreOpen.value = false;
}

function onMoreMenuSelect(item) {
  runAction(item.action);
}

// Contextual actions built by buildProfileHeaderActions expose stable hooks such as
// data-profile-action="message", data-profile-action="call", and data-profile-action="more".
const primaryHeaderActions = computed(() => (snapshot.value.headerActions || []).filter((item) => !item.isMore));
const moreHeaderAction = computed(() => (snapshot.value.headerActions || []).find((item) => item.isMore));
const moreMenuItems = computed(() => (snapshot.value.moreItems || []).map((item) => ({
  key: item.action,
  action: item.action,
  icon: item.icon,
  label: t(item.label)
})));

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
  'is-loading': snapshot.value.loading,
  'is-modal': props.inModal
}));

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  snapshot.value = props.controller.getSnapshot();
  unsubscribeLanguage = i18n.subscribe(() => languageVersion.value++, lifecycle);
});

onBeforeUnmount(() => {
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
      Button.profile-rating(v-if="snapshot.starsRating" variant="subtle" size="xs" icon="star" icon-size="sm" @click="runAction('rating')") {{ snapshot.starsRating.level }}
    .profile-header-actions(v-if="!isUnavailable" data-testid="peer-profile-actions")
      Button.profile-primary-action(
        v-for="item in primaryHeaderActions"
        :key="item.id"
        variant="secondary"
        size="md"
        :icon="item.icon"
        icon-size="lg"
        :data-profile-action="item.id"
        :disabled="item.disabled"
        @click="runAction(item.action, item.value)"
      ) {{ t(item.label) }}
      .profile-more(v-if="moreHeaderAction")
        Button.profile-primary-action(
          ref="moreButton"
          variant="secondary"
          size="md"
          :icon="moreHeaderAction.icon"
          icon-size="lg"
          data-profile-action="more"
          aria-haspopup="menu"
          :disabled="moreHeaderAction.disabled"
          :aria-expanded="moreOpen"
          @click.stop="moreOpen = !moreOpen"
        ) {{ t(moreHeaderAction.label) }}
        ActionMenu.profile-more-menu(
          :open="moreOpen"
          :items="moreMenuItems"
          align="end"
          position="bottom"
          @select="onMoreMenuSelect"
          @close="closeMoreMenu"
        )

  section.profile-section.profile-status-card(
    v-if="!snapshot.loading && isUnavailable"
    data-testid="peer-profile-unavailable"
    role="status"
  )
    .profile-row.profile-row-static
      Icon.profile-row-icon(name="info")
      span.profile-row-copy
        strong {{ snapshot.isDeleted ? t('HiddenName') : t('StarGiftUnavailableTitle') }}
        small {{ snapshot.isDeleted ? t('Deleted') : t('ALongTimeAgo') }}

  section.profile-section.profile-error-card(v-else-if="!snapshot.loading && snapshot.error")
    StateBlock(
      kind="error"
      icon="info"
      :message="t('Error.AnError')"
      :action-label="t('Retry')"
      action-test-id="peer-profile-retry"
      test-id="peer-profile-error"
      compact
      @action="retry"
    )

  .profile-sections(v-else-if="!snapshot.loading")
    section.profile-section.profile-section-overview(v-if="snapshot.phone || snapshot.username || snapshot.location || snapshot.about || snapshot.peerIdDisplay || snapshot.birthday || snapshot.contactNote")
      Button.profile-row(v-if="snapshot.phone" variant="subtle" size="md" full-width @click="runAction('openPhone')")
        Icon.profile-row-icon(name="phone")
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
        Icon.profile-row-icon(name="username")
        span.profile-row-copy
          strong {{ snapshot.username }}
          small {{ t('Username') }}
        Button.profile-row-action(variant="ghost" size="xs" icon="qr" icon-size="lg" icon-only :aria-label="t('QRCode.Title')" @click.stop="runAction('qr')" @keydown="stopRowKeydown")
      Button.profile-row(v-if="snapshot.location" variant="subtle" size="md" full-width @click="runAction('location', snapshot.location)")
        Icon.profile-row-icon(name="location")
        span.profile-row-copy
          strong {{ snapshot.location }}
          small {{ t('ChatLocation') }}
      .profile-row.profile-row-multiline.profile-row-about(
        v-if="snapshot.about"
        data-testid="peer-profile-about"
        @click="onAboutRowClick"
      )
        Icon.profile-row-icon(name="info")
        span.profile-row-copy
          ProfileAboutText(:text="snapshot.about" :peer="snapshot.peer" :middleware="middleware")
          small {{ t(aboutLabelKey) }}
      Button.profile-row(v-if="snapshot.peerIdDisplay" variant="subtle" size="md" full-width test-id="peer-profile-id" @click="runAction('copyPeerId', peerIdText)")
        span.profile-row-icon.profile-row-icon-text(aria-hidden="true") ID
        span.profile-row-copy
          strong(dir="ltr") {{ peerIdText }}
          small {{ t('PeerInfo.Id') }}
      .profile-row.profile-row-static(v-if="snapshot.peerIdDisplay?.dcId" data-testid="peer-profile-dc")
        Icon.profile-row-icon(name="data")
        span.profile-row-copy
          strong(dir="ltr") {{ dcValueLabel }}
          small Telegram · {{ t('Profile.DataCenter') }}
      Button.profile-row(v-if="snapshot.birthday" variant="subtle" size="md" full-width data-profile-action="birthday" @click="runAction('birthday', snapshot.birthday)")
        Icon.profile-row-icon(name="gift")
        span.profile-row-copy
          strong {{ snapshot.birthday.label }}
          small {{ t('Birthday') }}
        Icon.profile-row-action(name="calendar")
      Button.profile-row.profile-row-multiline(v-if="snapshot.contactNote" variant="subtle" size="md" full-width @click="runAction('copy', snapshot.contactNote)")
        Icon.profile-row-icon(name="note")
        span.profile-row-copy
          strong {{ snapshot.contactNote }}
          small {{ t('Note') }}

    section.profile-section.profile-section-business-hours(
      v-if="snapshot.businessWorkHours"
      data-testid="peer-profile-business-hours"
    )
      Button.profile-row(
        variant="subtle"
        size="md"
        full-width
        test-id="peer-profile-business-hours-toggle"
        :aria-expanded="businessHoursExpanded ? 'true' : 'false'"
        @click="businessHoursExpanded = !businessHoursExpanded"
      )
        Icon.profile-row-icon(name="clock")
        span.profile-row-copy
          strong {{ t('BusinessHoursProfile') }}
          small.profile-hours-summary
            span(:class="snapshot.businessWorkHours.isOpenNow ? 'profile-hours-open' : 'profile-hours-closed'") {{ snapshot.businessWorkHours.isOpenNow ? t('BusinessHoursProfileNowOpen') : t('BusinessHoursProfileNowClosed') }}
            span(v-if="snapshot.businessWorkHours.summary") {{ snapshot.businessWorkHours.summary }}
        Icon.profile-row-action(:name="businessHoursExpanded ? 'up' : 'down'")
      ul.profile-hours-list(v-if="businessHoursExpanded" data-testid="peer-profile-business-hours-list")
        li.profile-hours-day(v-for="day in snapshot.businessWorkHours.days" :key="day.key" :class="{'is-today': day.isToday}")
          span.profile-hours-day-name {{ day.label }}
          span.profile-hours-day-value {{ day.enabled ? day.hours : t('BusinessHoursProfileClose') }}

    section.profile-section.profile-section-settings(v-if="!snapshot.isMe")
      .profile-toggle-row(
        data-testid="peer-profile-notifications"
        @click="onNotificationsRowClick"
      )
        Icon.profile-row-icon(:name="snapshot.muted ? 'mute' : 'unmute'")
        span.profile-row-copy
          strong {{ t('Notifications') }}
        Switch(
          :checked="!snapshot.muted"
          :aria-label="t('Notifications')"
          test-id="peer-profile-notifications-switch"
          @change="runAction('toggleMute', !$event)"
        )

    section.profile-section.profile-section-shared-media(
      v-if="snapshot.sharedMediaRows.length"
      data-testid="peer-profile-shared-media"
    )
      Button.profile-row.profile-row-compact(
        v-for="row in snapshot.sharedMediaRows"
        :key="row.id"
        variant="subtle"
        size="md"
        full-width
        :data-shared-media-row="row.id"
        @click="runAction('openSharedMedia', row)"
      )
        Icon.profile-row-icon(:name="row.icon")
        span.profile-row-copy
          strong {{ t(row.langKey, [row.count]) }}
        Icon.profile-row-action(name="next")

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
        Icon.profile-row-icon(name="group")
        span.profile-row-copy
          strong {{ snapshot.chatManagement.participantsCount > 0 ? t(snapshot.chatManagement.membersLangKey, [snapshot.chatManagement.participantsCount]) : t(snapshot.chatManagement.membersTitleLangKey) }}
        Button.profile-row-action(
          v-if="snapshot.chatManagement.canInviteUsers"
          variant="ghost"
          size="xs"
          icon="adduser"
          icon-size="lg"
          icon-only
          test-id="peer-profile-add-members"
          :aria-label="t('AddMembers')"
          @click.stop="runAction('addMembers')"
          @keydown="stopRowKeydown"
        )
        Icon.profile-row-action(v-if="!snapshot.chatManagement.canInviteUsers" name="next")
      Button.profile-row.profile-row-compact(
        v-if="snapshot.chatManagement.canViewAdmins"
        variant="subtle"
        size="md"
        full-width
        test-id="peer-profile-admins"
        @click="runAction('openAdmins')"
      )
        Icon.profile-row-icon(name="admin")
        span.profile-row-copy
          strong {{ t('Administrators') }}
        span.profile-row-count(v-if="snapshot.chatManagement.adminsCount") {{ snapshot.chatManagement.adminsCount }}
        Icon.profile-row-action(name="next")

    section.profile-section(v-if="snapshot.link || snapshot.personalChannel || snapshot.hasSavedMusic || snapshot.stories.length || snapshot.postsCount")
      Button.profile-row(v-if="snapshot.link" variant="subtle" size="md" full-width @click="runAction('openLink')")
        Icon.profile-row-icon(name="link")
        span.profile-row-copy
          strong {{ snapshot.link }}
          small {{ snapshot.usernames.length > 1 ? `${t('UsernameAlso')}: ${snapshot.usernames.slice(1).join(', ')}` : t('SetUrlPlaceholder') }}
      Button.profile-row(v-if="snapshot.hasSavedMusic" variant="subtle" size="md" full-width data-profile-action="saved-music" @click="runAction('openSavedMusic')")
        Icon.profile-row-icon(name="music")
        span.profile-row-copy
          strong {{ snapshot.music?.label || t('SavedMusic') }}
          small {{ t('SavedMusic') }}
        Icon.profile-row-action(name="next")
      Button.profile-row(v-if="snapshot.personalChannel" variant="subtle" size="md" full-width @click="runAction('openPersonalChannel', snapshot.personalChannel)")
        Icon.profile-row-icon(name="channel")
        span.profile-row-copy
          strong {{ snapshot.personalChannel.title }}
          small {{ t('AccDescrChannel') }}
        Icon.profile-row-action(name="next")
      Button.profile-row(v-if="snapshot.stories.length || snapshot.postsCount" variant="subtle" size="md" full-width @click="runAction(snapshot.stories.length ? 'openStories' : 'openPosts')")
        Icon.profile-row-icon(name="story")
        span.profile-row-copy
          strong {{ t('ProfileStories') }}
          small {{ snapshot.postsCount }}
        Icon.profile-row-action(name="next")
      .profile-story-previews(v-if="snapshot.stories.length" data-testid="peer-profile-stories")
        button.profile-story-preview(v-for="story in snapshot.stories" :key="story.id" type="button" :class="{unread: story.isUnread}" :aria-label="`${t('ProfileStories')} ${story.id}`" @click="runAction('openStory', story)")
          Icon(name="story")

    section.profile-section.profile-section-navigation(v-if="snapshot.commonGroupsCount")
      Button.profile-row.profile-row-compact(
        variant="subtle"
        size="md"
        full-width
        test-id="peer-profile-common-groups"
        @click="runAction('openGroups')"
      )
        Icon.profile-row-icon(name="group")
        span.profile-row-copy
          strong {{ t('CommonGroups', [snapshot.commonGroupsCount]) }}
        Icon.profile-row-action(name="next")

    section.profile-section.profile-section-gifts(v-if="snapshot.pinnedGifts.length" data-testid="peer-profile-pinned-gifts")
      SectionHeader(variant="muted" uppercase :title="t('Profile.PinnedGifts')")
      .profile-pinned-gifts
        button.profile-pinned-gift(v-for="gift in snapshot.pinnedGifts" :key="backend.model.gift.savedDetails(gift.saved)?.messageId || gift.id" type="button" :aria-label="`${t('Gift')} ${gift.id || ''}`" @click="runAction('openGift', gift)")
          Icon(name="gift")

    section.profile-section.profile-section-bot(v-if="snapshot.botInfo || snapshot.bot")
      Button.profile-row(
        v-if="backend.supports('bots.miniApps') && (editPreviews || backend.model.peer.botProfile(snapshot.botInfo)?.hasPreviews)"
        variant="subtle" size="md" full-width @click="openPreviews"
      )
        Icon.profile-row-icon(name="camera")
        span.profile-row-copy
          strong {{ t('BotPreviews.Title') }}
      Button.profile-row(v-if="backend.model.peer.botProfile(snapshot.botInfo)?.privacyPolicyUrl" variant="subtle" size="md" full-width @click="runAction('openBotPrivacy', snapshot.botInfo)")
        Icon.profile-row-icon(name="privacypolicy")
        span.profile-row-copy
          strong {{ t('BotPrivacyPolicy') }}
      Button.profile-row(v-if="backend.model.peer.botProfile(snapshot.botInfo)?.menuButton" variant="subtle" size="md" full-width @click="runAction('openBotApp')")
        Icon.profile-row-icon(name="bots")
        span.profile-row-copy
          strong {{ t('PeerInfo.AppFooter') }}
      Button.profile-row(v-if="snapshot.bot" variant="subtle" size="md" full-width @click="runAction('report')")
        Icon.profile-row-icon(name="flag")
        span.profile-row-copy
          strong {{ t('ReportChat') }}

    section.profile-section.profile-section-recommended-bots(v-if="snapshot.recommendedBots.length" data-testid="peer-profile-recommended-bots")
      SectionHeader(variant="muted" uppercase :title="t('FilterAllBots')")
      Button.profile-community-row(v-for="bot in snapshot.recommendedBots" :key="bot.id" variant="subtle" size="md" full-width @click="runAction('openRecommendedBot', getRecommendedBotPeerId(bot))")
        PeerProfileAvatar(:middleware="middleware" :peer-id="getRecommendedBotPeerId(bot)" :size="48")
        span.profile-row-copy
          strong {{ getRecommendedBotName(bot, t('FilterAllBots')) }}
          small(v-if="bot.username") @{{ bot.username }}
        Icon.profile-row-action(name="next")

    section.profile-section.profile-section-community(v-if="snapshot.linkedCommunity" data-testid="peer-profile-linked-community")
      Button.profile-community-row(variant="subtle" size="md" full-width @click="runAction('openCommunity', snapshot.linkedCommunity)")
        PeerProfileAvatar(:middleware="middleware" :peer-id="snapshot.linkedCommunity.peerId" :size="48")
        span.profile-row-copy
          strong {{ snapshot.linkedCommunity.title }}
          small {{ snapshot.linkedCommunity.count || t('Community.Title') }}
        Icon.profile-row-action(name="next")

    section.profile-section.profile-section-danger(v-if="snapshot.capabilities.block || snapshot.capabilities.unblock || snapshot.chatManagement?.canLeave")
      Button.profile-danger-row(v-if="snapshot.capabilities.block || snapshot.capabilities.unblock" variant="danger" size="md" full-width @click="runAction(snapshot.capabilities.block ? 'block' : 'unblock')")
        Icon.profile-row-icon(:name="snapshot.capabilities.block ? 'lock' : 'lockoff'")
        span {{ t(snapshot.capabilities.block ? 'BlockUser' : 'Unblock') }}
      Button.profile-danger-row(v-if="snapshot.chatManagement?.canLeave" variant="danger" size="md" full-width test-id="peer-profile-leave" @click="runAction('leaveChat')")
        Icon.profile-row-icon(name="logout")
        span {{ t(snapshot.chatManagement.leaveLangKey) }}

  StateBlock(v-if="!snapshot.loading && !snapshot.name && !isUnavailable && !snapshot.error" kind="empty" :message="t('Profile.Info.User')")
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
@use './profileSurface' as profile;
.profile-content-native {
  box-sizing: border-box;
  width: 100%;
  padding: 0 var(--ds-space-3) var(--ds-space-5);
  color: var(--primary-text-color);
  background: var(--background-color);
}

.profile-content-native.is-modal {
  padding: 0 var(--ds-space-3) var(--ds-space-4);
}

.profile-header {
  @include profile.profile-header-hero();
  border-radius: 0 0 var(--ds-radius-xl) var(--ds-radius-xl);
  --profile-avatar-center-y: var(--ds-size-92);
  background: linear-gradient(160deg, var(--surface-color, var(--ds-viewer-surface-card)), var(--background-color));
}

.profile-content-native.is-modal .profile-header {
  padding-top: var(--ds-space-5);
  --profile-avatar-center-y: var(--ds-size-88);
}

.profile-avatar-button {
  @include profile.profile-avatar-trigger(var(--ds-size-136));
}

.profile-identity {
  @include profile.profile-identity-stack(var(--ds-space-1));
}

.profile-name-row {
  @include profile.profile-name-row();
}

.profile-name {
  max-width: 100%;
  margin: 0;
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-bold);
  line-height: var(--ds-leading-ratio-tight);
  text-align: center;
  overflow-wrap: anywhere;
}

.profile-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-ratio-snug);
}

.profile-rating {
  @include profile.profile-rating-pill(var(--ds-space-2));
}

.profile-header-actions {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  width: min(100%, var(--ds-size-520));
  gap: var(--ds-space-2);
  margin-top: var(--ds-space-1);
}

.profile-primary-action.ds-button {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: var(--ds-space-1);
  width: 100%;
  min-width: 0;
  min-height: var(--ds-space-16);
  padding: var(--ds-space-2) var(--ds-space-1);
  border: 0;
  border-radius: var(--ds-radius-md-lg);
  color: var(--primary-text-color);
  background: var(--surface-color, var(--ds-profile-surface-90));
  font: inherit;
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-ratio-tight);
  cursor: pointer;
}

.profile-primary-action :deep(.ds-button__label) {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-primary-action.ds-button:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.profile-primary-action .tgico {
  font-size: var(--ds-text-2xl);
}

.profile-more {
  position: relative;
  min-width: 0;
}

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
.profile-danger-row,
.profile-row.ds-button,
.profile-community-row.ds-button,
.profile-danger-row.ds-button {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: var(--ds-space-3);
  width: 100%;
  min-height: var(--ds-space-15-5);
  padding: var(--ds-space-2-5) var(--ds-space-3-5);
  border: 0;
  border-radius: 0;
  border-bottom: var(--ds-border-width-hairline) solid color-mix(in srgb, var(--secondary-text-color) var(--ds-pct-12), transparent);
  color: var(--primary-text-color);
  background: transparent;
  font: inherit;
  white-space: normal;
  text-align: start;
  cursor: pointer;
}

.profile-row :deep(.ds-button__label),
.profile-community-row :deep(.ds-button__label),
.profile-danger-row :deep(.ds-button__label) {
  display: contents;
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
  line-height: var(--ds-leading-ratio-snug);
}

.profile-row-copy small {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-ratio-snug);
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

.profile-pinned-gifts,
.profile-story-previews {
  position: static;
  top: auto;
  left: auto;
  width: auto;
  height: auto;
  transform: none;
  opacity: 1;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-3) var(--ds-space-3-5) var(--ds-space-3-5);
}

.profile-pinned-gift::before {
  content: none;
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
  @include profile.profile-hours-summary();
}

.profile-hours-open {
  @include profile.profile-hours-status(var(--primary-color));
}

.profile-hours-closed {
  @include profile.profile-hours-status(var(--danger-color, var(--ds-color-red-profile)));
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
  line-height: var(--ds-leading-ratio-snug);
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

.profile-danger-row.ds-button {
  min-height: var(--ds-space-14-5);
  color: var(--danger-color, var(--ds-color-red-profile));
}

.profile-danger-row .profile-row-icon {
  color: inherit;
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
