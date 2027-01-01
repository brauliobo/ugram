<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import AppSelectPeers from '@components/appSelectPeers';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import formatDuration from '@helpers/formatDuration';
import {getMiddleware} from '@helpers/middleware';
import tsNow from '@helpers/tsNow';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import backend from '@backend';

const props = defineProps({
  inactiveChannels: {type: Array, required: true},
  onSelectionChange: {type: Function, required: true},
  onFirstRender: {type: Function, required: true}
});

const selectorHostRef = ref(null);
const middlewareHelper = getMiddleware();

onMounted(() => {
  if(!selectorHostRef.value) return;
  const datesMap = new Map();
  const selector = new AppSelectPeers({
    middleware: middlewareHelper.get(),
    appendTo: selectorHostRef.value,
    onChange: (value) => {
      props.onSelectionChange(value, selector);
    },
    onFirstRender: () => {
      props.onFirstRender();
      selector.checkForTriggers();
      selector.scrollable.onAdditionalScroll();
    },
    multiSelect: true,
    noSearch: true,
    sectionNameLangPackKey: 'LeastActiveCommunities',
    avatarSize: 'abitbigger',
    peerType: [],
    getSubtitleForElement: async(peerId) => {
      const date = datesMap.get(peerId);
      const duration = tsNow(true) - date;
      return i18n('InactiveChannel', [
        backend.model.peer.isBroadcastChannel(await backend.peers.get(peerId)) ?
          i18n('InactiveChannel.Broadcast') :
          i18n('InactiveChannel.Group'),
        wrapFormattedDuration(formatDuration(duration, 1))
      ]);
    }
  });
  selector.scrollable.attachBorderListeners();
  const peerIds = props.inactiveChannels.map(({id, date}) => {
    const peerId = id.toPeerId(true);
    datesMap.set(peerId, date);
    return peerId;
  });
  selector.renderResultsFunc(peerIds);
});

onBeforeUnmount(() => {
  middlewareHelper.destroy();
});
</script>

<template lang="pug">
.popup-channels-too-much-body(ref="selectorHostRef" data-testid="channels-too-much-popup-content")
</template>
