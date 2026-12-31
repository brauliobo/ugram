import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {createGroupPermissionsActions} from '@components/vueTabs/groupPermissionsActions';
import backend, {BACKEND_EVENTS} from '@backend';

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
        actions: createGroupPermissionsActions({openPermissions}),
        events: {
          subscribeToMigration: (listener) => {
            this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_MIGRATE, ({migrateFrom, migrateTo}) => {
              listener(migrateFrom, migrateTo);
            }));
          },
          subscribeToParticipant: (listener) => {
            this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_PARTICIPANT, listener));
          }
        }
      };
    },
    onOpenAfterTimeout: function() {
      this.scrollable.onScroll();
    }
  });
}
