<script setup lang="ts">
import {getIconContent} from '@components/icon';

const props = defineProps<{icon: Icon}>();
</script>

<template lang="pug">
span.tgico(:class="`tgico-${props.icon}`" aria-hidden="true") {{ getIconContent(props.icon) }}
</template>
