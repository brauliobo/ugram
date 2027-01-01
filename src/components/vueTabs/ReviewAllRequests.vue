<script setup>
import backend from '@backend';
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({snapshot: {type: Object, required: true}});
const emit = defineEmits(['review']);
const {t} = createI18nAdapter();

function review(approved) {
  const key = approved ? 'ApproveAllRequests' : 'DismissAllRequests';
  confirmationPopup({
    titleLangKey: key,
    descriptionLangKey: key + 'Confirm',
    descriptionLangArgs: [props.snapshot.total],
    button: {langKey: key, isDanger: !approved}
  }).then(() => emit('review', approved), ignoreConfirmationCancel);
}
</script>

<template lang="pug">
Stack(
  v-if="backend.supports('chats.invites') && !snapshot.query && snapshot.total > 0 && !snapshot.isLoading"
  direction="row"
  gap="xs"
)
  Button(variant="primary" :disabled="snapshot.actionPeerId !== undefined" test-id="approve-all" @click="review(true)") {{ t('ApproveAllRequests') }}
  Button(variant="ghost" :disabled="snapshot.actionPeerId !== undefined" test-id="dismiss-all" @click="review(false)") {{ t('DismissAllRequests') }}
</template>
