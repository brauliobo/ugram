import backend from '@backend';
import {PrivacyKeyKind, PrivacyRuleKind} from '@backend/model';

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
  const [phonePrivacy, user, fullUser] = await Promise.all([
    backend.privacy.getRule(PrivacyKeyKind.PHONE_NUMBER),
    backend.peers.get(peerId),
    backend.profile.getFull({peerId})
  ]);
  const isContact = backend.model.peer.isContact(user);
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
        await backend.contacts.remove([options.data.peerId]);
        if(!disposed)
          options.close();
        return true;
      } catch(error) {
        return reportError(error);
      } finally {
        saving = false;
      }
    },
    async setNotifications(enabled) {
      if(disposed)
        return false;
      try {
        await backend.dialogs.setMute({peerId: options.data.peerId, muted: !enabled});
        return true;
      } catch(error) {
        return reportError(error);
      }
    },
    async refreshProfile() {
      if(disposed)
        return;
      return backend.profile.getFull({peerId: options.data.peerId, fresh: true});
    },
    async refreshUser() {
      if(disposed)
        return;
      return backend.peers.get(options.data.peerId);
    },
    dispose() {
      disposed = true;
    }
  };
}
