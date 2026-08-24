<script setup lang="ts">
import {getIconContent} from '@components/icon';

const props = defineProps<{onCreate: () => void}>();
</script>

<template lang="pug">
button.calls-create(type="button" data-testid="create-new-call" @click="props.onCreate()")
  span.tgico.calls-create__icon(v-html="getIconContent('phone')")
  span Create New Call
</template>
