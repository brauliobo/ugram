import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {i18n, I18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {foldersSidebarSource} from '@stores/foldersSidebar';
import {unconfirmedAuthorizationsSource} from '@stores/unconfirmedAuthorizations';
import styles from '@components/sidebarLeft/newAuthorization.module.scss';
import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import anchorCallback from '@helpers/dom/anchorCallback';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';

function getFirstAuthorization(authorizations) {
  return authorizations[0];
}

function getAuthorizationAccessibleLabel(authorization, total) {
  const position = total > 1 ? `1/${total}. ` : '';
  return position + I18n.format('UnconfirmedAuthTitle', true) + ' ' +
    I18n.format('UnconfirmedAuthSingle', true, [formatAuthorizationOrigin(authorization)]);
}

function defaultShowAuthorizationConfirmed(openActiveSessions) {
  void import('@components/toast').then(({hideToast, toast, toastNew}) => {
      const devicesLink = anchorCallback(() => {
        hideToast();
        void openActiveSessions().catch(() => toastNew({langPackKey: 'Error.AnError'}));
      });
      devicesLink.append(i18n('Settings'), ' > ', i18n('Devices'));
      const content = document.createDocumentFragment();
      const title = document.createElement('strong');
      title.append(i18n('UnconfirmedAuthConfirmed'));
      content.append(title, document.createElement('br'), i18n('UnconfirmedAuthConfirmedMessage', [devicesLink]));
      toast(content, undefined, 5000);
  });
}

export function formatAuthorizationOrigin(authorization) {
  return [authorization.device, authorization.location].filter(Boolean).join(', ');
}

function areAuthorizationSnapshotsEqual(prev, next) {
  return prev.authorization === next.authorization &&
    prev.authorizations === next.authorizations &&
    prev.collapsed === next.collapsed &&
    prev.processing === next.processing &&
    prev.total === next.total;
}

export function createNewAuthorizationController(options = {}) {
  const authorizationsSource = options.authorizationsSource || unconfirmedAuthorizationsSource;
  const sidebarSource = options.foldersSidebarSource || foldersSidebarSource;
  const managers = options.managers || rootScope.managers;
  const actions = options.actions || {};
  const popups = new Set();
  let disposed = false;
  const initialAuthorizations = authorizationsSource.getSnapshot();
  const observable = createObservableSnapshot({
    authorization: getFirstAuthorization(initialAuthorizations),
    authorizations: initialAuthorizations,
    collapsed: !!sidebarSource.getSnapshot().isSidebarCollapsed,
    processing: false,
    total: initialAuthorizations.length
  }, {equals: areAuthorizationSnapshotsEqual});
  const cleanups = [
    authorizationsSource.subscribe(update),
    sidebarSource.subscribe(update)
  ];

  function update() {
    if(disposed) return;
    const authorizations = authorizationsSource.getSnapshot();
    observable.setSnapshot((snapshot) => ({
      ...snapshot,
      authorization: getFirstAuthorization(authorizations),
      authorizations,
      collapsed: !!sidebarSource.getSnapshot().isSidebarCollapsed,
      total: authorizations.length
    }));
  }

  async function openActiveSessions() {
    if(actions.openActiveSessions) return actions.openActiveSessions();
    const appSidebarLeft = await getAppSidebarLeft();
    const authorizations = await managers.appAccountManager.getAuthorizations();
    appSidebarLeft.openActiveSessions(authorizations.authorizations);
  }

  function showAuthorizationConfirmed() {
    if(actions.showAuthorizationConfirmed) {
      actions.showAuthorizationConfirmed();
      return;
    }
    defaultShowAuthorizationConfirmed(openActiveSessions);
  }

  function showAuthorizationPrevented(authorization) {
    if(actions.showAuthorizationPrevented) {
      actions.showAuthorizationPrevented(authorization);
      return;
    }
    void Promise.all([
      import('@/vue'),
      import('@components/sidebarLeft/AuthorizationPreventedPopup.vue')
    ]).then(([{VueRegionMode}, {default: AuthorizationPreventedPopup}]) => {
      if(disposed) return;
      const popup = createVuePopup({
        className: styles.popup,
        closable: false,
        layoutComponent: AuthorizationPreventedPopup,
        layoutProps: {authorization},
        loading: true,
        mode: VueRegionMode.PURE_VAPOR,
        overlayClosable: false,
        showAvatar: false,
        testId: 'authorization-prevented-popup'
      });
      popups.add(popup);
      popup.addEventListener('closeAfterTimeout', () => popups.delete(popup));
      popup.show();
    });
  }

  async function perform(action) {
    const snapshot = observable.getSnapshot();
    const authorization = snapshot.authorization;
    if(disposed || snapshot.processing || !authorization) return false;
    observable.setSnapshot({...snapshot, processing: true});
    try {
      const result = action === 'confirm' ?
        await managers.appAccountManager.confirmUnconfirmedAuthorization(authorization.hash) :
        await managers.appAccountManager.resetAuthorization(authorization.hash);
      if(!result) throw new Error('Authorization action failed');
      if(action === 'confirm') showAuthorizationConfirmed();
      else setTimeout(() => {
        if(!disposed) showAuthorizationPrevented(authorization);
      }, 0);
      return true;
    } catch(error) {
      if(actions.onError) actions.onError(error);
      else void import('@components/toast').then(({toastNew}) => toastNew({
        langPackKey: error?.type === 'FRESH_RESET_AUTHORISATION_FORBIDDEN' ?
          'RecentSessions.Error.FreshReset' : 'Error.AnError'
      }));
      return false;
    } finally {
      observable.setSnapshot({...observable.getSnapshot(), processing: false});
    }
  }

  function showActions() {
    const snapshot = observable.getSnapshot();
    const authorization = snapshot.authorization;
    if(!authorization || disposed) return;
    void import('@/vue').then(({VueRegionMode}) => {
      if(disposed) return;
      let popup;
      popup = createVuePopup({
        buttons: [
          {
            id: 'confirm',
            isDefault: true,
            langKey: 'UnconfirmedAuthConfirm',
            callback: () => perform('confirm')
          },
          {
            id: 'deny',
            isDanger: true,
            langKey: 'UnconfirmedAuthDeny',
            callback: () => perform('deny')
          }
        ],
        closable: true,
        description: I18n.format('UnconfirmedAuthSingle', true, [formatAuthorizationOrigin(authorization)]),
        layoutProps: {},
        mode: VueRegionMode.PURE_VAPOR,
        showAvatar: false,
        testId: 'unconfirmed-authorization-actions',
        title: snapshot.total > 1 ?
          `1/${snapshot.total} ${I18n.format('UnconfirmedAuthTitle', true)}` : I18n.format('UnconfirmedAuthTitle', true)
      });
      popups.add(popup);
      popup.addEventListener('closeAfterTimeout', () => popups.delete(popup));
      popup.show();
    });
  }

  update();
  return {
    dispose() {
      if(disposed) return;
      disposed = true;
      cleanups.splice(0).forEach((cleanup) => cleanup());
      popups.forEach((popup) => popup.destroy());
      popups.clear();
    },
    getAuthorizationAccessibleLabel,
    getSnapshot: observable.getSnapshot,
    perform,
    showActions,
    subscribe: observable.subscribe
  };
}
