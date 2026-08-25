<script setup vapor>
import avatarStyles from '@components/communities/communityAvatar.module.scss';

defineProps({
  fill: {type: String, default: 'currentColor'}
});
</script>

<template lang="pug">
svg(:class="avatarStyles.Decoration" width="125" height="100" viewBox="0 0 125 100" fill="none" aria-hidden="true")
  path(opacity=".15" d="M26 12c-5 9-4 21-4 33v10c0 16 0 25 8 38-8-5-10-13-12-25l-4-22c-3-17-2-25 12-34Z" :fill="fill")
  path(opacity=".1" d="M10 26c-1 8 2 22 6 42 2 12 4 19 9 24-7-4-9-10-12-19L6 54c-5-14-5-21 4-28Z" :fill="fill")
</template>
