<script setup vapor>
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

<style scoped>
.settings-profile-card {
  margin-block-end: .75rem;
  padding: 1rem;
  border: 1px solid rgba(var(--primary-text-color-rgb), .06);
  border-radius: .875rem;
  background: var(--ugram-ux-shell-detail-surface, var(--background-color));
}

.settings-profile-main {
  display: grid;
  grid-template-columns: 4.5rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 1rem;
}

.settings-profile-avatar {
  display: grid;
  width: 4.5rem;
  height: 4.5rem;
  overflow: hidden;
  place-items: center;
  border-radius: 50%;
  background: var(--primary-color);
  color: #fff;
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
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

.settings-profile-account {
  display: flex;
  min-width: 0;
  margin-block-start: .25rem;
  padding: 0;
  gap: .25rem .75rem;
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
  margin-block-start: .75rem;
  padding-block-start: .75rem;
  border-block-start: 1px solid var(--ugram-shell-divider, var(--border-color));
  color: var(--danger-color, #e53935);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
}

@media (max-width: 600px) {
  .settings-profile-main {
    grid-template-columns: 3.75rem minmax(0, 1fr);
    gap: .75rem;
  }

  .settings-profile-avatar {
    width: 3.75rem;
    height: 3.75rem;
  }

  .settings-profile-main :deep(.settings-profile-actions) {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
