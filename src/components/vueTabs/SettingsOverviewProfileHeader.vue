<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SettingsOverviewProfileActions from '@components/vueTabs/SettingsOverviewProfileActions.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  languageVersion: {type: Number, default: 0},
  middleware: {type: [Function, Object], required: false},
  t: {type: Function, required: true}
});

const snapshot = ref(props.controller.getSnapshot());
let unsubscribe;

const statusText = computed(() => {
  props.languageVersion;
  const status = snapshot.value.status;
  switch(status.kind) {
    case 'bot': return props.t('Bot');
    case 'online': return props.t('Online');
    case 'recently':
    case 'last-week':
    case 'last-month':
    case 'offline': return props.t('Lately');
    default: return '';
  }
});

const accountLines = computed(() => {
  const account = snapshot.value.account;
  return [
    account.phone && {id: 'phone', label: account.phone},
    account.username && {id: 'username', label: `@${account.username}`},
    account.about && {id: 'about', label: account.about}
  ].filter(Boolean);
});

function runAction(id) {
  return props.controller.runAction(id);
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  void props.controller.refresh().catch(() => {});
});

onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribe = undefined;
  props.controller.dispose();
});
</script>

<template lang="pug">
section.settings-profile-card(
  data-testid="settings-profile"
  :aria-busy="snapshot.loading"
  :aria-label="snapshot.name || t('Settings')"
)
  .settings-profile-main
    .settings-profile-avatar(data-testid="settings-profile-avatar" aria-hidden="true")
      SessionAvatar(
        v-if="middleware"
        :peer-id="snapshot.peerId"
        :size="72"
        :middleware="middleware"
      )
      span.settings-profile-initials(v-else) {{ snapshot.avatar.initials || '?' }}
    .settings-profile-copy
      h2.settings-profile-name(data-testid="settings-profile-name") {{ snapshot.name || t('Loading') }}
      p.settings-profile-status(v-if="statusText" data-testid="settings-profile-status") {{ statusText }}
      ul.settings-profile-account(v-if="accountLines.length" aria-label="Account details")
        li(v-for="line in accountLines" :key="line.id" :data-testid="`settings-profile-${line.id}`") {{ line.label }}
    SettingsOverviewProfileActions(
      :disabled="snapshot.loading && !snapshot.name"
      :on-action="runAction"
      :t="t"
    )
  p.settings-profile-error(v-if="snapshot.error" role="alert" data-testid="settings-profile-error")
    | {{ snapshot.error.message || t('Error.AnError') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.settings-profile-card {
  container-type: inline-size;
  margin-block-end: var(--ds-space-3);
  padding: var(--ds-space-3-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-lg);
  background: var(--ugram-ux-shell-detail-surface, var(--ds-surface-elevated));
}

.settings-profile-main {
  display: grid;
  grid-template-columns: var(--ds-space-15) minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--ds-space-3);
}

.settings-profile-avatar {
  display: grid;
  width: var(--ds-space-15);
  height: var(--ds-space-15);
  overflow: hidden;
  place-items: center;
  border-radius: var(--ds-radius-pill);
  background: var(--ds-accent-telegram);
  color: var(--ds-on-accent);
}

.settings-profile-avatar :deep(.session-avatar),
.settings-profile-avatar :deep(.avatar) {
  width: 100%;
  height: 100%;
}

.settings-profile-initials {
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
  font-weight: var(--type-weight-emphasis);
}

.settings-profile-copy {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
}

.settings-profile-name,
.settings-profile-status,
.settings-profile-account,
.settings-profile-error {
  margin: 0;
}

.settings-profile-name {
  overflow: hidden;
  font-size: var(--type-profile-name-size);
  line-height: var(--type-profile-name-leading);
  font-weight: var(--type-weight-emphasis);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settings-profile-status,
.settings-profile-account {
  color: var(--ds-text-secondary);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

.settings-profile-status {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settings-profile-account {
  display: flex;
  min-width: 0;
  margin-block-start: var(--ds-space-1);
  padding: 0;
  gap: var(--ds-space-0-5) var(--ds-space-2-5);
  flex-wrap: wrap;
  list-style: none;
}

.settings-profile-account li {
  overflow: hidden;
  max-width: 100%;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settings-profile-error {
  margin-block-start: var(--ds-space-3);
  padding-block-start: var(--ds-space-3);
  border-block-start: var(--ds-border-width-hairline) solid var(--ugram-shell-divider, var(--ds-border-default));
  color: var(--ds-danger);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

@container (max-width: #{bp.$compact-max}) {
  .settings-profile-main {
    grid-template-columns: var(--ds-space-14) minmax(0, 1fr);
    gap: var(--ds-space-2-5) var(--ds-space-3);
  }

  .settings-profile-avatar {
    width: var(--ds-space-14);
    height: var(--ds-space-14);
  }

  .settings-profile-main :deep(.settings-profile-actions) {
    grid-column: 1 / -1;
    justify-content: flex-end;
    padding-block-start: var(--ds-space-1-5);
    border-block-start: var(--ds-border-subtle-line);
  }
}

@media (max-width: bp.$mobile-max) {
  .settings-profile-main {
    grid-template-columns: var(--ds-space-14) minmax(0, 1fr);
    gap: var(--ds-space-2-5) var(--ds-space-3);
  }

  .settings-profile-avatar {
    width: var(--ds-space-14);
    height: var(--ds-space-14);
  }

  .settings-profile-main :deep(.settings-profile-actions) {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
