<script setup>
import AdsToggle from '@components/vueTabs/AdsToggle.vue';
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import contextMenuController from '@helpers/contextMenuController';
import {getMiddleware} from '@helpers/middleware';
import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import lottieLoader from '@lib/lottie/lottieLoader';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import appImManager from '@lib/appImManager';
import {createAdapterLifecycle, createAppSettingsAdapter, createAppStateAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import {
  SETTINGS_DESKTOP_ROWS,
  SETTINGS_MAIN_ROWS,
  filterSettingsRows,
  getActiveSessionsCount,
  matchesSettingsQuery,
  shouldShowTonStars
} from '@components/vueTabs/settingsModel';
import InterfaceScaleControl from '@components/vueTabs/InterfaceScaleControl.vue';
import SettingsOverviewProfileHeader from '@components/vueTabs/SettingsOverviewProfileHeader.vue';
import SettingsOverviewActionPopup from '@components/vueTabs/SettingsOverviewActionPopup.vue';
import {createSettingsOverviewActions} from '@/vue/settings/settingsOverviewActions';
import {createSettingsOverviewController} from '@/vue/settings/settingsOverviewController';
import {createSettingsOverviewProfileActions} from '@/vue/settings/settingsOverviewProfileActions';
import {createSettingsOverviewProfileController} from '@/vue/settings/settingsOverviewProfileController';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import {availabilitySource} from '@stores/sessionConfig';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import backend, {BACKEND_EVENTS} from '@backend';

const props = defineProps({
  tab: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const appStateAdapter = createAppStateAdapter();
const settingsAdapter = createAppSettingsAdapter();


const settingsOverviewController = createSettingsOverviewController({
  premium: backend.session.peekPremium()
});
const settingsOverviewActions = createSettingsOverviewActions(settingsOverviewController);

const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const settingsSearchQuery = ref('');
const availability = useObservableSnapshot(availabilitySource);
const premiumBlocked = computed(() => !availability.value.premiumPurchase);
const premium = ref(backend.session.peekPremium());
const authorizations = ref();
const connectedBot = ref();
const starsBalance = ref();
const tonBalance = ref();
const hasTonTransactions = ref(false);

const activeSessionsCount = computed(() => authorizations.value ? getActiveSessionsCount(authorizations.value.sessions.length, connectedBot.value) : '');
const showTonStars = computed(() => shouldShowTonStars(hasTonTransactions.value, tonBalance.value));

function visibleRows(rows) {
  const supported = rows.filter((row) => !row.feature || backend.supports(row.feature));
  return computed(() => filterSettingsRows(supported, settingsSearchQuery.value, t));
}
const filteredMainRows = visibleRows(SETTINGS_MAIN_ROWS);
const filteredDesktopRows = visibleRows(SETTINGS_DESKTOP_ROWS);
const showInterfaceScaleSection = computed(() => matchesSettingsQuery([
  'Settings.DefaultInterfaceScale',
  'Settings.InterfaceScale'
], settingsSearchQuery.value, t));

const showPremiumRow = computed(() => matchesSettingsQuery(['Premium.Boarding.Title'], settingsSearchQuery.value, t));
const showBusinessRow = computed(() => matchesSettingsQuery(['Telegram Business'], settingsSearchQuery.value, (value) => value));
const showStarsRow = computed(() => starsBalance.value !== undefined && matchesSettingsQuery(['MenuTelegramStars'], settingsSearchQuery.value, t));
const showTonRow = computed(() => showTonStars.value && matchesSettingsQuery(['MenuTelegramStarsTon'], settingsSearchQuery.value, t));
const showSendGiftRow = computed(() => matchesSettingsQuery(['Chat.Menu.SendGift'], settingsSearchQuery.value, t));
const showServicesSection = computed(() => !premiumBlocked.value && (
  showPremiumRow.value || showBusinessRow.value || showStarsRow.value || showTonRow.value || showSendGiftRow.value
));

let getAuthorizationsPromise;
const profileMiddleware = props.tab.middlewareHelper || getMiddleware();
const ownsProfileMiddleware = !props.tab.middlewareHelper;
const profileController = createSettingsOverviewProfileController({
  actions: createSettingsOverviewProfileActions({openEdit: props.tab.open.editProfile}),
  appSettings: settingsAdapter,
  lifecycle,
  peerId: backend.session.peekMyId()
});

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function setSetting(path, value) {
  void settingsAdapter.setPath(path, value);
  settings.value = settingsAdapter.getSnapshot();
}

function handleRowKeydown(event, action) {
  if(event.key !== 'Enter' && event.key !== ' ') {
    return;
  }
  event.preventDefault();
  action();
}

function openNavigation(target) {
  props.tab.open[target]?.();
}

async function askSupport() {
  try {
    await confirmationPopup({
      titleLangKey: 'AskAQuestion',
      descriptionLangKey: 'AskAQuestionInfo',
      button: {langKey: 'AskAQuestion'}
    });
    await appImManager.setInnerPeer({peerId: await backend.account.getSupportPeer()});
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  }
}

function onRowClick(row) {
  if(row.id === 'changePhone') return import('@components/popups/accountPhone').then(({changePhone}) => changePhone());
  if(row.id === 'support') return askSupport();
  if(row.special === 'activeSessions') {
    void onDevicesClick();
    return;
  }
  openNavigation(row.id);
}

function getRowRightLabel(row) {
  if(row.special === 'activeSessions') {
    return activeSessionsCount.value;
  }
  return row.titleRight ? t(row.titleRight) : '';
}

function getAuthorizations(overwrite = false) {
  if(getAuthorizationsPromise && !overwrite) {
    return getAuthorizationsPromise;
  }
  const promise = getAuthorizationsPromise = backend.account.getSessions();
  void promise.finally(() => {
    if(getAuthorizationsPromise === promise) {
      getAuthorizationsPromise = undefined;
    }
  });
  return promise;
}

async function updateActiveSessions(overwrite = false) {
  const botPromise = backend.business.getConnectedBot(overwrite).then((bot) => {
    connectedBot.value = bot;
    return bot;
  }, () => connectedBot.value);
  const [nextAuthorizations] = await Promise.all([
    getAuthorizations(overwrite),
    botPromise
  ]);
  if(lifecycle.disposed) {
    return;
  }
  authorizations.value = nextAuthorizations;
}

async function loadStars(overwrite = false) {
  if(!backend.supports('payments.stars')) return;
  const [starsStatus, tonStatus] = await Promise.all([
    backend.payments.getStarsStatus(overwrite),
    backend.payments.getStarsStatusTon(overwrite)
  ]);
  if(lifecycle.disposed) {
    return;
  }
  starsBalance.value = Number(backend.model.payment.formatStarsAmount(starsStatus.balance));
  tonBalance.value = String(tonStatus.balance.amount);
  hasTonTransactions.value = hasTonTransactions.value || !!tonStatus.history?.length;
}

async function onDevicesClick() {
  if(!authorizations.value) {
    await updateActiveSessions();
  }
  try {
    connectedBot.value = await backend.business.getConnectedBot(true);
  } catch(_error) {
    // Keep the latest event-backed snapshot while the sessions tab opens.
  }
  props.tab.open.activeSessions({
    authorizations: authorizations.value || {sessions: []},
    connectedBot: connectedBot.value,
    onClose: () => {
      void updateActiveSessions(true);
    }
  });
}

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);
subscribeToRootScopeEvent(BACKEND_EVENTS.PREMIUM_TOGGLE, (value) => {
  premium.value = value;
  settingsOverviewController.setPremium(value);
}, lifecycle);
subscribeToRootScopeEvent(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, (bot) => {
  connectedBot.value = bot;
}, lifecycle);
subscribeToRootScopeEvent(BACKEND_EVENTS.STARS_BALANCE, () => {
  void loadStars();
}, lifecycle);

const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

onMounted(() => {
  props.tab.container.classList.add('settings-container');
  lottieLoader.loadLottieWorkers();
  void updateActiveSessions();
  void loadStars(true);
});

onBeforeUnmount(() => {
  contextMenuController.close();
  props.tab.container.classList.remove('settings-container', 'profile-container');
  profileController.dispose();
  lifecycle.dispose();
  settingsOverviewController.dispose();
  if(ownsProfileMiddleware) {
    profileMiddleware.destroy();
  }
});
</script>

<template lang="pug">
div.settings-overview(data-testid="settings-overview" :dir="isRTL ? 'rtl' : 'ltr'")
  SettingsOverviewProfileHeader(
    :controller="profileController"
    :language-version="languageVersion"
    :middleware="profileMiddleware"
    :t="t"
  )

  .settings-search-shell
    SearchInput(
      v-model="settingsSearchQuery"
      input-test-id="settings-search"
      input-class="settings-search-input"
      :aria-label="t('Search')"
      :placeholder="t('Search')"
    )

  .sidebar-left-section-container(v-if="filteredMainRows.length" data-testid="settings-section-main")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content.profile-buttons
          SectionHeader(variant="muted" :title="t('Settings.Section.Main')")
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-for="row in filteredMainRows"
            :key="row.id"
            :data-testid="row.testId"
            role="button"
            tabindex="0"
            @click="onRowClick(row)"
            @keydown="handleRowKeydown($event, () => onRowClick(row))"
          )
            .row-title-row.row-row
              .row-title {{ t(row.label) }}
              .row-title.row-title-right.row-title-right-secondary(v-if="row.special === 'activeSessions' || row.titleRight") {{ getRowRightLabel(row) }}
            span.row-icon.tgico(:class="row.icon") {{ getIconContent(row.icon) }}

  .sidebar-left-section-container(v-if="showInterfaceScaleSection" data-testid="settings-section-scale")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          InterfaceScaleControl(
            :settings="settings"
            :set-setting="setSetting"
            :t="t"
            toggle-test-id="settings-default-interface-scale"
            slider-test-id="settings-interface-scale-slider"
          )

  .sidebar-left-section-container(v-if="showServicesSection" data-testid="settings-premium-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          SectionHeader(variant="muted" :title="t('Settings.Section.Services')")
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="showPremiumRow" data-testid="settings-row-premium" role="button" tabindex="0" @click="settingsOverviewActions.premium" @keydown="handleRowKeydown($event, settingsOverviewActions.premium)")
            .row-title-row.row-row
              .row-title {{ t('Premium.Boarding.Title') }}
              .row-title.row-title-right.row-title-right-secondary(v-if="premium") {{ t('TelegramPremiumSubscribedTitle') }}
            span.row-icon.tgico.star.row-icon-premium-color {{ getIconContent('star') }}
          AdsToggle(v-if="showPremiumRow && premium && backend.supports('account.sponsoredMessages')" :t="t")
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="showBusinessRow" data-testid="settings-row-business" role="button" tabindex="0" @click="openNavigation('business')" @keydown="handleRowKeydown($event, () => openNavigation('business'))")
            .row-title-row.row-row
              .row-title Telegram Business
            span.row-icon.tgico.tools {{ getIconContent('tools') }}
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="showStarsRow" data-testid="settings-row-stars" role="button" tabindex="0" @click="settingsOverviewActions.stars" @keydown="handleRowKeydown($event, settingsOverviewActions.stars)")
            .row-title-row.row-row
              .row-title {{ t('MenuTelegramStars') }}
              .row-title.row-title-right.row-title-right-secondary {{ starsBalance }}
            span.row-icon.tgico.star.row-icon-stars-color {{ getIconContent('star') }}
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="showTonRow" data-testid="settings-row-stars-ton" role="button" tabindex="0" @click="settingsOverviewActions.ton" @keydown="handleRowKeydown($event, settingsOverviewActions.ton)")
            .row-title-row.row-row
              .row-title {{ t('MenuTelegramStarsTon') }}
              .row-title.row-title-right.row-title-right-secondary {{ formatNanoton(tonBalance || '0') }}
            span.row-icon.tgico.ton {{ getIconContent('ton') }}
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(v-if="showSendGiftRow" data-testid="settings-row-send-gift" role="button" tabindex="0" @click="settingsOverviewActions.sendGift" @keydown="handleRowKeydown($event, settingsOverviewActions.sendGift)")
            .row-title-row.row-row
              .row-title {{ t('Chat.Menu.SendGift') }}
            span.row-icon.tgico.gift {{ getIconContent('gift') }}

  .sidebar-left-section-container(v-if="filteredDesktopRows.length" data-testid="settings-section-desktop")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          SectionHeader(variant="muted" :title="t('Settings.Section.Desktop')")
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            v-for="row in filteredDesktopRows"
            :key="row.id"
            :data-testid="row.testId"
            role="button"
            tabindex="0"
            @click="onRowClick(row)"
            @keydown="handleRowKeydown($event, () => onRowClick(row))"
          )
            .row-title-row.row-row
              .row-title {{ t(row.label) }}
              .row-title.row-title-right.row-title-right-secondary(v-if="row.titleRight") {{ t(row.titleRight) }}
            span.row-icon.tgico(:class="row.icon") {{ getIconContent(row.icon) }}

  SettingsOverviewActionPopup(
    :controller="settingsOverviewController"
    :open-external="(url) => appImManager.openUrl(url)"
    :rtl="isRTL"
    :t="t"
  )
</template>

<style scoped>
.settings-overview .sidebar-left-section-content :deep(.row.row-with-padding.row-with-icon) {
  padding-inline-start: var(--ds-space-16);
}
</style>
