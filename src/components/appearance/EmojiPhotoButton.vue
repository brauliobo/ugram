<script setup>
import backend from '@backend';
import Button from '@/vue/common/buttons/Button.vue';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({group: Boolean, isForum: Boolean, onFinish: Function});
const {t} = createI18nAdapter();
function pick(event) {
  const anchor = event.currentTarget;
  void import('@components/appearance/emoji').then(({pickEmojiPhoto}) =>
    pickEmojiPhoto(anchor, props.group, {isForum: props.isForum, onFinish: props.onFinish}));
}
</script>

<template lang="pug">
Button(v-if="backend.supports('account.appearance')" variant="ghost" icon="smile" full-width @click="pick") {{ t('EmojiProfilePhoto') }}
</template>
