import rootScope from '@lib/rootScope';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {createGroupPermissionsActions} from '@components/vueTabs/groupPermissionsActions';
import backend from '@backend';

export function createAppGroupPermissionsVueTab(options) {
  return scaffoldVueTab({
    title: 'ChannelPermissions',
    getComponentModule: () => import('../vueTabs/GroupPermissionsTab.vue'),
    getComponentProps: function(payload) {
      const openPermissions = (chatId, participant) => {
        options.openPermissions(this.slider, chatId, participant);
      };
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard) => {
            this.isConfirmationNeededOnClose = guard;
          },
          container: this.container,
          content: this.content,
          scrollable: this.scrollable,
          middleware: this.middlewareHelper.get()
        },
        payload,
        managers: {
          appChatsManager: backend.chats,
          appProfileManager: backend.profile,
          appUsersManager: backend.users,
          getConfig: () => backend.session.getConfig(),
          getAppConfig: () => backend.session.getAppConfig()
        },
        actions: createGroupPermissionsActions({openPermissions}),
        events: {
          subscribeToMigration: (listener) => {
            this.listenerSetter.add(rootScope)('dialog_migrate', ({migrateFrom, migrateTo}) => {
              listener(migrateFrom, migrateTo);
            });
          },
          subscribeToParticipant: (listener) => {
            this.listenerSetter.add(rootScope)('chat_participant', listener);
          }
        }
      };
    },
    onOpenAfterTimeout: function() {
      this.scrollable.onScroll();
    }
  });
}
