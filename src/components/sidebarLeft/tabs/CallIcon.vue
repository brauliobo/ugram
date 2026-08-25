<script setup vapor>import {getIconContent} from '@components/icon';
const props = defineProps({
    icon: {type: null, required: true}
});
</script>

<template lang="pug">
span.tgico(:class="`tgico-${props.icon}`" aria-hidden="true") {{ getIconContent(props.icon) }}
</template>
