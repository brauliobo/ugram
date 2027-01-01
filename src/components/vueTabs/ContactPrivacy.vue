<script setup>
import {onMounted, ref} from 'vue';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import backend from '@backend';
import showPickUserPopup from '@components/popups/pickUser';

defineProps({t: {type: Function, required: true}});
const emit = defineEmits(['blocked', 'error']);
const busy = ref(false);
const contacts = backend.supports('contacts');
const suggestions = ref();

onMounted(async() => {
  if(!contacts) return;
  try {
    suggestions.value = await backend.contacts.getSuggestionsEnabled();
  } catch(error) {
    emit('error', error);
  }
});

async function run(action) {
  busy.value = true;
  try {
    await action();
  } catch(error) {
    if(!isConfirmationCanceled(error)) emit('error', error);
  } finally {
    busy.value = false;
  }
}

function toggleSuggestions() {
  return run(async() => {
    const enabled = !suggestions.value;
    if(!enabled) await confirmationPopup({
      descriptionLangKey: 'SuggestContactsAlert',
      button: {langKey: 'Disable', isDanger: true}
    });
    await backend.contacts.setSuggestionsEnabled(enabled);
    suggestions.value = enabled;
  });
}

function deleteSynced() {
  return run(async() => {
    const count = await backend.contacts.getSyncedCount();
    await confirmationPopup({
      titleLangKey: 'DeleteSyncedContacts',
      descriptionLangKey: 'DeleteSyncedContactsAlert',
      descriptionLangArgs: [count],
      button: {langKey: 'Delete', isDanger: true}
    });
    await backend.contacts.deleteSynced();
    toastNew({langPackKey: 'DeleteSyncedContactsDone'});
  });
}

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
  return run(async() => {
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
  });
}
</script>

<template lang="pug">
.sidebar-left-section-container(v-if="contacts || rows.length" data-testid="contact-privacy")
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
        label.row.no-subtitle.row-clickable.hover-effect(v-if="suggestions !== undefined")
          .row-title-row.row-row
            .row-title {{ t('SuggestContacts') }}
            .row-title.row-title-right
              .checkbox-field.checkbox-field-toggle
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="suggestions"
                  :disabled="busy"
                  :aria-label="t('SuggestContacts')"
                  @click.prevent="toggleSuggestions"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
        button.row.no-subtitle.row-clickable.hover-effect.danger(
          v-if="contacts"
          :disabled="busy"
          @click="deleteSynced"
        )
          .row-title-row.row-row
            .row-title {{ t('DeleteSyncedContacts') }}
</template>
