<script setup>
import {onMounted, ref} from 'vue';

const props = defineProps({render: {type: Function, required: true}});
const element = ref();
onMounted(() => props.render(element.value));
</script>

<template lang="pug">
.date-picker-cell-photo(ref="element" aria-hidden="true")
</template>
