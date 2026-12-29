<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {formatAuthorizationOrigin} from '@components/sidebarLeft/newAuthorizationController';
import DsButton from '@/vue/common/DsButton.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({controller: {type: Object, required: true}});
const i18n = createI18nAdapter();
const snapshot = ref(props.controller.getSnapshot());
let unsubscribe;
const authorization = computed(() => snapshot.value.authorization);
const title = computed(() => {
  const value = i18n.t('UnconfirmedAuthTitle');
  return snapshot.value.total > 1 ? `1/${snapshot.value.total} ${value}` : value;
});
function perform(action) {
  void props.controller.perform(action);
}

function showActions() {
  props.controller.showActions();
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((next) => {
    snapshot.value = next;
    document.body.classList.toggle('has-unconfirmed-authorization', !!next.authorization);
  });
  document.body.classList.toggle('has-unconfirmed-authorization', !!authorization.value);
});
onBeforeUnmount(() => {
  unsubscribe?.();
  document.body.classList.remove('has-unconfirmed-authorization');
  i18n.dispose?.();
});
</script>

<template lang="pug">
template(v-if="authorization")
  DsButton.new-auth-collapsed.hover-effect(
    v-if="snapshot.collapsed"
    variant="ghost"
    full-width
    :aria-label="props.controller.getAuthorizationAccessibleLabel(authorization, snapshot.total)"
    test-id="new-authorization-collapsed"
    @click="showActions"
  ) 🔐
  DsStack.notice.new-auth-notice(
    v-else
    direction="column"
    align="center"
    gap="xs"
    role="alert"
    aria-live="assertive"
    aria-atomic="true"
    data-testid="new-authorization"
  )
    .title.new-auth-title {{ title }}
    .subtitle.new-auth-subtitle {{ i18n.t('UnconfirmedAuthSingle', [formatAuthorizationOrigin(authorization)]) }}
    DsStack.actions.new-auth-actions(direction="row" align="center" justify="center" gap="xs" wrap)
      DsButton.new-auth-action.rp-overflow.hover-primary-effect(
        variant="ghost"
        size="sm"
        :disabled="snapshot.processing"
        @click="perform('confirm')"
      ) {{ i18n.t('UnconfirmedAuthConfirm') }}
      DsButton.new-auth-action.rp-overflow.hover-danger-effect(
        variant="danger"
        size="sm"
        :disabled="snapshot.processing"
        @click="perform('deny')"
      ) {{ i18n.t('UnconfirmedAuthDeny') }}
</template>

<style scoped lang="scss">
@use '../../scss/variables' as *;

.new-auth-collapsed {
  height: var(--ds-space-15);
  padding: 0;
  color: inherit;
  font-size: var(--ds-text-3xl);
}

.new-auth-notice {
  padding: var(--ds-space-2) var(--ds-space-3) var(--ds-space-2-5);
  border-radius: $border-radius-medium;
  background-color: var(--light-filled-secondary-text-color);
  text-align: center;
}

.new-auth-title {
  color: var(--primary-text-color);
  font-size: var(--type-caption-size);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--type-caption-leading);
}

.new-auth-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
}

.new-auth-actions {
  margin-top: var(--ds-space-0-5);
}

.new-auth-action {
  min-height: var(--ds-space-7-5);
  padding: var(--ds-space-1) var(--ds-space-2-5);
  font-size: var(--type-caption-size);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--type-caption-leading);
}
</style>
