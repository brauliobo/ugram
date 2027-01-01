import backend from '@backend';
import {PrivacyRuleKind} from '@backend/model';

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
    return original || backend.model.input.textWithEntities('', []);
  return backend.model.input.textWithEntities(text, []);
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
  return phonePrivacy.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.DISALLOW_ALL) &&
    !phonePrivacy.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.ALLOW_USERS && rule.users.includes(userId));
}

export async function loadEditContactData(peerId) {
  const userId = peerId.toUserId();
  const [isContact, phonePrivacy, user, fullUser] = await Promise.all([
    backend.users.isContact(userId),
    backend.privacy.getRule('inputPrivacyKeyPhoneNumber'),
    backend.users.getUser(userId),
    backend.profile.getProfile(userId)
  ]);
  const isNew = !isContact;
  const notificationsEnabled = isNew ? true : !await backend.account.isPeerMuted({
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
    originalFirstName: isNew ? '' : backend.model.peer.firstName(user),
    originalLastName: isNew ? '' : backend.model.peer.lastName(user)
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
        await backend.contacts.add({
          peerId: data.userId,
          firstName: validation.firstName,
          lastName: validation.lastName,
          phone: data.user.phone || '',
          sharePhone: shouldSharePhone(data) ? draft.sharePhone : undefined
        });
        if(draft.note !== undefined && !areTextWithEntitiesEqual(draft.note, data.fullUser?.note))
          await backend.profile.setUserNote(data.userId, draft.note);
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
        await backend.users.deleteContacts([options.data.userId]);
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
        await backend.messages.togglePeerMute({peerId: options.data.peerId});
        return true;
      } catch(error) {
        return reportError(error);
      }
    },
    async refreshProfile() {
      if(disposed)
        return;
      await backend.profile.refreshFullPeer(options.data.peerId);
      if(disposed)
        return;
      return backend.profile.getProfile(options.data.userId);
    },
    async refreshUser() {
      if(disposed)
        return;
      return backend.users.getUser(options.data.userId);
    },
    dispose() {
      disposed = true;
    }
  };
}
