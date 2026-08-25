function areTextWithEntitiesEqual(left, right) {
  if(left?.text !== right?.text)
    return false;
  const leftEntities = left?.entities || [];
  const rightEntities = right?.entities || [];
  if(leftEntities.length !== rightEntities.length)
    return false;
  return leftEntities.every((entity, index) => JSON.stringify(entity) === JSON.stringify(rightEntities[index]));
}

export function createContactNote(text, original) {
  if(text === (original?.text || ''))
    return original || {_: 'textWithEntities', text: '', entities: []};
  return {_: 'textWithEntities', text, entities: []};
}

export function validateEditContactDraft(draft) {
  const firstName = draft.firstName.trim();
  return {
    firstName,
    firstNameError: firstName ? undefined : 'EditContact.FirstNameRequired',
    lastName: draft.lastName.trim(),
    valid: !!firstName
  };
}

export function isEditContactDirty(draft, data) {
  return draft.firstName !== data.originalFirstName ||
    draft.lastName !== data.originalLastName ||
    (draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, data.fullUser?.note));
}

function canSharePhone(phonePrivacy, userId) {
  return phonePrivacy.some((rule) => rule._ === 'privacyValueDisallowAll') &&
    !phonePrivacy.some((rule) => rule._ === 'privacyValueAllowUsers' && rule.users.includes(userId));
}

export async function loadEditContactData(peerId, managers) {
  const userId = peerId.toUserId();
  const [isContact, phonePrivacy, user, fullUser] = await Promise.all([
    managers.usersManager.isContact(userId),
    managers.privacyManager.getPrivacy('inputPrivacyKeyPhoneNumber'),
    managers.usersManager.getUser(userId),
    managers.profileManager.getProfile(userId)
  ]);
  const isNew = !isContact;
  const notificationsEnabled = isNew ? true : !await managers.notificationsManager.isPeerLocalMuted({
    peerId,
    respectType: false
  });
  return {
    peerId,
    userId,
    user,
    fullUser,
    isNew,
    phonePrivacy,
    notificationsEnabled,
    originalFirstName: isNew ? '' : user.first_name || '',
    originalLastName: isNew ? '' : user.last_name || ''
  };
}

export function shouldSharePhone(data) {
  return data.isNew && canSharePhone(data.phonePrivacy, data.userId);
}

export function createEditContactController(options) {
  let saving = false;
  let disposed = false;

  function reportError(error) {
    options.onError?.(error);
    return false;
  }

  return {
    isSaving: () => saving,
    async save(draft, data) {
      if(disposed || saving || !isEditContactDirty(draft, data))
        return false;
      const validation = validateEditContactDraft(draft);
      if(!validation.valid)
        return reportError({type: 'FIRST_NAME_REQUIRED'});
      saving = true;
      try {
        await options.managers.usersManager.addContact(
          data.userId,
          validation.firstName,
          validation.lastName,
          data.user.phone || '',
          shouldSharePhone(data) ? draft.sharePhone : undefined
        );
        if(draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, data.fullUser?.note))
          await options.managers.profileManager.updateUserNote(data.userId, draft.note);
        if(!disposed)
          options.close();
        return true;
      } catch(error) {
        return reportError(error);
      } finally {
        saving = false;
      }
    },
    async deleteContact() {
      if(disposed || saving)
        return false;
      saving = true;
      try {
        await options.managers.usersManager.deleteContacts([options.data.userId]);
        if(!disposed)
          options.close();
        return true;
      } catch(error) {
        return reportError(error);
      } finally {
        saving = false;
      }
    },
    async toggleNotifications() {
      if(disposed)
        return false;
      try {
        await options.managers.messagesManager.togglePeerMute({peerId: options.data.peerId});
        return true;
      } catch(error) {
        return reportError(error);
      }
    },
    async refreshProfile() {
      if(disposed)
        return;
      await options.managers.profileManager.refreshFullPeer(options.data.peerId);
      if(disposed)
        return;
      return options.managers.profileManager.getProfile(options.data.userId);
    },
    async refreshUser() {
      if(disposed)
        return;
      return options.managers.usersManager.getUser(options.data.userId);
    },
    dispose() {
      disposed = true;
    }
  };
}
