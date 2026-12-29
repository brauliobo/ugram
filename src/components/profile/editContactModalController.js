import getPeerId from '@appManagers/utils/peers/getPeerId';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import {getUserFullName} from '@helpers/peerDisplayName';
import {createEditContactActions} from '@components/vueTabs/editContactActions';
import {
  createContactNote,
  createEditContactController,
  isEditContactDirty,
  loadEditContactData,
  shouldSharePhone,
  validateEditContactDraft
} from '@components/vueTabs/editContactModel';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess,
  subscribeToRootScopeEvent
} from '@/vue/adapters';

function createDefaultManagers() {
  const access = createManagerAccess();
  return {
    usersManager: access.get('appUsersManager'),
    privacyManager: access.get('appPrivacyManager'),
    profileManager: access.get('appProfileManager'),
    notificationsManager: access.get('appNotificationsManager'),
    messagesManager: access.get('appMessagesManager')
  };
}

export function createEditContactModalController(options) {
  const managers = options.managers || createDefaultManagers();
  const actions = options.actions || createEditContactActions({managers});
  const i18n = options.i18nAdapter || createI18nAdapter();
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();

  let data;
  let firstName = '';
  let lastName = '';
  let noteText = '';
  let sharePhone = true;
  let formattedPhone = '';
  let notificationsEnabled = true;
  let isLoading = true;
  let isSaving = false;
  let isPhotoBusy = false;
  let loadError = false;
  let languageVersion = 0;
  let editContactController;
  let subscribed = false;

  const t = (key, args) => {
    void languageVersion;
    return i18n.t(key, args);
  };

  const currentDraft = () => ({
    firstName,
    lastName,
    note: createContactNote(noteText, data?.fullUser?.note),
    sharePhone
  });

  const buildSnapshot = () => {
    const draft = currentDraft();
    const validation = validateEditContactDraft(draft);
    const isDirty = !!data && isEditContactDirty(draft, data);
    const isNew = !!data?.isNew;
    const hasPersonalPhoto = !!data?.fullUser?.personal_photo;
    const showSharePhone = !!data && isNew && shouldSharePhone(data);
    const profileName = getUserFullName(data?.user);
    const phoneTitle = data?.user?.phone ? (formattedPhone || data.user.phone) : t('MobileHidden');

    return {
      peerId: options.peerId,
      data,
      ready: !!data,
      firstName,
      lastName,
      noteText,
      sharePhone,
      formattedPhone,
      notificationsEnabled,
      isLoading,
      isSaving,
      isPhotoBusy,
      loadError,
      ariaBusy: isLoading || isSaving,
      languageVersion,
      validation,
      firstNameInvalid: !validation.valid && !firstName,
      isDirty,
      isNew,
      hasPersonalPhoto,
      showSharePhone,
      showSuggestBirthday: !!data && !isNew && !data.fullUser?.birthday,
      profileName,
      phoneTitle,
      modalTitle: t(isNew ? 'AddContactTitle' : 'EditContact'),
      saveLabel: t(isNew ? 'Done' : 'Save'),
      saveDisabled: isLoading || isSaving || !validation.valid,
      setPhotoLabel: t(hasPersonalPhoto ? 'UserInfo.UpdatePhotoFor' : 'UserInfo.SetPhotoFor', [profileName]),
      suggestPhotoLabel: t('UserInfo.SuggestPhotoFor', [profileName]),
      sharePhoneCaption: t('NewContact.Exception.ShareMyPhoneNumber.Desc', [profileName])
    };
  };

  let snapshot = buildSnapshot();

  const emit = () => {
    if(lifecycle.disposed) {
      return;
    }
    snapshot = buildSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const close = () => {
    options.onClose?.();
  };

  const showError = (message, error) => {
    console.error(message, error);
    actions.notify('Error.AnError');
  };

  const refreshProfile = async() => {
    if(!editContactController || !data) {
      return;
    }
    const fullUser = await editContactController.refreshProfile();
    if(fullUser && !lifecycle.disposed) {
      data = {...data, fullUser};
      emit();
    }
  };

  const initialize = async(focusFirstName) => {
    isLoading = true;
    loadError = false;
    emit();
    try {
      const loaded = await loadEditContactData(options.peerId, managers);
      if(lifecycle.disposed) {
        return false;
      }
      data = loaded;
      firstName = loaded.user.first_name || '';
      lastName = loaded.user.last_name || '';
      noteText = loaded.fullUser?.note?.text || '';
      formattedPhone = loaded.user.phone ? formatUserPhone(loaded.user.phone) : '';
      sharePhone = true;
      notificationsEnabled = loaded.notificationsEnabled;
      editContactController?.dispose();
      editContactController = createEditContactController({
        managers,
        data: loaded,
        close,
        onError: (error) => showError('edit contact action error', error)
      });
      isLoading = false;
      emit();
      await focusFirstName?.();
      return true;
    } catch(error) {
      if(lifecycle.disposed) {
        return false;
      }
      loadError = true;
      isLoading = false;
      emit();
      showError('load edit contact error', error);
      return false;
    }
  };

  return {
    t,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    start(focusFirstName) {
      if(!subscribed) {
        subscribed = true;
        i18n.subscribe(() => {
          languageVersion++;
          emit();
        }, lifecycle);
        subscribeToRootScopeEvent('notify_settings', async(update) => {
          if(!data || update.peer?._ !== 'notifyPeer' || getPeerId(update.peer.peer) !== options.peerId) {
            return;
          }
          const muted = await managers.notificationsManager.isMuted(update.notify_settings);
          if(!lifecycle.disposed) {
            notificationsEnabled = !muted;
            emit();
          }
        }, lifecycle, options.eventSource);
        subscribeToRootScopeEvent('peer_title_edit', async({peerId: updatedPeerId}) => {
          if(updatedPeerId !== options.peerId || !editContactController) {
            return;
          }
          const user = await editContactController.refreshUser();
          if(user && !lifecycle.disposed && data) {
            data = {...data, user};
            emit();
          }
        }, lifecycle, options.eventSource);
      }
      return initialize(focusFirstName);
    },
    initialize,
    close,
    setFirstName(value) {
      firstName = value;
      emit();
    },
    setLastName(value) {
      lastName = value;
      emit();
    },
    setNoteText(value) {
      noteText = value;
      emit();
    },
    setSharePhone(checked) {
      sharePhone = !!checked;
      emit();
    },
    async toggleNotifications(checked) {
      notificationsEnabled = !!checked;
      emit();
      const ok = await editContactController?.toggleNotifications();
      if(!ok && !lifecycle.disposed) {
        notificationsEnabled = !checked;
        emit();
      }
      return !!ok;
    },
    pickPhoto(suggest) {
      if(!data || isPhotoBusy) {
        return;
      }
      actions.pickPhoto({
        userId: data.userId,
        suggest,
        onStart: () => {
          isPhotoBusy = true;
          emit();
        },
        onUploaded: async() => {
          await refreshProfile();
          if(!lifecycle.disposed) {
            actions.notify(
              suggest ? 'UserInfo.PhotoSuggestedToast' : 'UserInfo.PhotoSetToast',
              [snapshot.profileName]
            );
          }
        },
        onError: (error) => showError('edit contact photo error', error),
        onFinish: () => {
          if(!lifecycle.disposed) {
            isPhotoBusy = false;
            emit();
          }
        }
      });
    },
    async resetPhoto() {
      if(!data || !await actions.confirmResetPhoto()) {
        return false;
      }
      isPhotoBusy = true;
      emit();
      try {
        await managers.profileManager.uploadContactProfilePhoto({userId: data.userId, save: true});
        await refreshProfile();
        if(!lifecycle.disposed) {
          actions.notify('UserInfo.PhotoResetToast');
        }
        return true;
      } catch(error) {
        showError('reset contact photo error', error);
        return false;
      } finally {
        if(!lifecycle.disposed) {
          isPhotoBusy = false;
          emit();
        }
      }
    },
    async suggestBirthday() {
      if(!data) {
        return false;
      }
      try {
        await actions.suggestBirthday({peerId: options.peerId, userId: data.userId});
        return true;
      } catch(error) {
        showError('suggest contact birthday error', error);
        return false;
      }
    },
    async deleteContact() {
      if(!editContactController || !await actions.confirmDelete()) {
        return false;
      }
      isSaving = true;
      emit();
      try {
        return await editContactController.deleteContact();
      } finally {
        if(!lifecycle.disposed) {
          isSaving = false;
          emit();
        }
      }
    },
    async save(focusFirstName) {
      if(!editContactController || !data) {
        return false;
      }
      if(!snapshot.validation.valid) {
        await focusFirstName?.();
        return false;
      }
      if(!snapshot.isDirty && !snapshot.isNew) {
        close();
        return true;
      }
      isSaving = true;
      emit();
      try {
        return await editContactController.save(currentDraft(), data);
      } finally {
        if(!lifecycle.disposed) {
          isSaving = false;
          emit();
        }
      }
    },
    handleKeydown(event, focusFirstName) {
      if(event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if(event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void this.save(focusFirstName);
      }
    },
    dispose() {
      editContactController?.dispose();
      lifecycle.dispose();
      listeners.clear();
    }
  };
}
