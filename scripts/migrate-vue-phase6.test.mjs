import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {convertSfcSource} from './migrate-vue-phase6.mjs';

test('converts typed Vue macros to runtime declarations before erasing TypeScript', () => {
  const source = `<script setup lang="ts">
type Props = {title: string, count?: number};
const props = withDefaults(defineProps<Props>(), {count: 2});
const emit = defineEmits<{save: [value: string]}>();
</script>
<template lang="pug">div {{ props.title }}</template>
<style lang="scss">.fixture { color: red; }</style>
`;
  const output = convertSfcSource(source, path.resolve('phase6-fixture.vue'));

  assert.doesNotMatch(output, /<script setup lang="ts">/);
  assert.match(output, /defineProps\(\{\s*title: \{ type: String, required: true \}/);
  assert.match(output, /count: \{ type: Number, required: false, default: 2 \}/);
  assert.match(output, /defineEmits\(\["save"\]\)/);
  assert.doesNotMatch(output, /\btype Props\b|defineProps</);
  assert.match(output, /<template lang="pug">div \{\{ props\.title \}\}<\/template>/);
  assert.match(output, /<style lang="scss">\.fixture \{ color: red; \}<\/style>/);
});
