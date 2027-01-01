<script setup>
import {ref} from 'vue';
import backend from '@backend';
import showPickUserPopup from '@components/popups/pickUser';

defineProps({t: {type: Function, required: true}});
const emit = defineEmits(['blocked', 'error']);
const busy = ref(false);
const rows = [
  {title: 'CloseFriends', friends: true, enabled: backend.supports('stories') && backend.supports('contacts')},
  {title: 'Stories.HideFrom', stories: true, enabled: backend.supports('stories') && backend.supports('users.block')},
  {title: 'BlockedUsers.Edit', enabled: backend.supports('users.block')}
].filter((row) => row.enabled);

async function getBlocked(stories) {
  const ids = [];
  let page;
  do {
    page = await backend.users.getBlocked({cursor: page?.nextCursor, limit: 100, stories});
    ids.push(...page.items);
  } while(!page.isEnd);
  return ids;
}

async function editList({title, friends, stories = false}) {
  busy.value = true;
  try {
    const initial = friends ? await backend.contacts.getCloseFriends() : await getBlocked(stories);
    showPickUserPopup({
      titleLangKey: title,
      initial,
      multiSelect: true,
      exceptSelf: true,
      peerType: friends ? ['contacts'] : ['dialogs', 'contacts'],
      filterPeerTypeBy: friends ?
        (peer) => backend.model.peer.isContact(peer) && backend.model.peer.isRegularUser(peer) :
        [stories ? 'isRegularUser' : 'isUser'],
      footerButtonProps: {langKey: 'Save', emptyLangKey: 'Save'},
      async onSelect(selected) {
        const peerIds = selected.map(({peerId}) => peerId);
        if(friends) await backend.contacts.setCloseFriends(peerIds);
        else {
          await backend.users.replaceBlocked({peerIds, previous: initial, stories});
          if(!stories) emit('blocked');
        }
      },
      onError: (error) => emit('error', error)
    });
  } catch(error) {
    emit('error', error);
  } finally {
    busy.value = false;
  }
}
</script>

<template lang="pug">
.sidebar-left-section-container(v-if="rows.length" data-testid="contact-privacy")
  .sidebar-left
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('Contacts') }}
        button.row.no-subtitle.row-clickable.hover-effect(
          v-for="row in rows"
          :key="row.title"
          :disabled="busy"
          @click="editList(row)"
        )
          .row-title-row.row-row
            .row-title {{ t(row.title) }}
</template>
