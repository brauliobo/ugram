<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {formatAuthorizationOrigin} from '@components/sidebarLeft/newAuthorizationController';
import styles from '@components/sidebarLeft/newAuthorization.module.scss';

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
  button(
    v-if="snapshot.collapsed"
    type="button"
    :class="[styles.collapsed, 'hover-effect']"
    :aria-label="props.controller.getAuthorizationAccessibleLabel(authorization, snapshot.total)"
    data-testid="new-authorization-collapsed"
    @click="showActions"
  ) 🔐
  .notice(
    v-else
    :class="styles.notice"
    role="alert"
    aria-live="assertive"
    aria-atomic="true"
    data-testid="new-authorization"
  )
    .title(:class="styles.title") {{ title }}
    .subtitle(:class="styles.subtitle") {{ i18n.t('UnconfirmedAuthSingle', [formatAuthorizationOrigin(authorization)]) }}
    .actions(:class="styles.actions")
      button(
        type="button"
        :class="[styles.action, 'rp-overflow', 'hover-primary-effect']"
        :disabled="snapshot.processing"
        @click="perform('confirm')"
      ) {{ i18n.t('UnconfirmedAuthConfirm') }}
      button(
        type="button"
        :class="[styles.action, styles.deny, 'rp-overflow', 'hover-danger-effect']"
        :disabled="snapshot.processing"
        @click="perform('deny')"
      ) {{ i18n.t('UnconfirmedAuthDeny') }}
</template>
