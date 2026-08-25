<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import usePeers from '@/vue/composables/usePeers';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getActiveSessionPeerTitle} from '@components/vueTabs/activeSessionsPeerTitle';

const props = defineProps({
    peerId: {type: Number, required: true},
    peersAdapter: {type: Object, required: false},
    username: {type: Boolean, required: false}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const unsubscribe = i18n.subscribe(() => languageVersion.value++, lifecycle);
const {peer} = usePeers({adapter: props.peersAdapter});
const value = peer(() => props.peerId);
const title = computed(() => {
    languageVersion.value;
    return getActiveSessionPeerTitle(value.value, props.peerId, {
        t: (key) => i18n.t(key),
        username: props.username
    });
});
onBeforeUnmount(() => {
    unsubscribe();
    lifecycle.dispose();
});
</script>

<template lang="pug">
span.session-peer-title {{ title }}
</template>
