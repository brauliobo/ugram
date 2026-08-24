import type {JSX} from 'solid-js';
import {render} from 'solid-js/web';
import type {Chat, CommunityPeerRequest} from '@layer';
import {i18n} from '@lib/langPack';
import type AvatarEdit from '@components/avatarEdit';
import AppSelectPeers from '@components/appSelectPeers';
import type {Middleware} from '@helpers/middleware';
import CommunityAvatar, {
  CommunityAvatarEditor
} from '@components/communities/communityAvatar';
import CommunityPeerDialogList, {
  CommunityDialogList,
  type CommunityPeerDialogListProps
} from '@components/communities/communityPeerDialogList';
import {CommunityPendingRequestRow} from '@components/communities/communityPendingRequest';
import type {CommunityManagementTabBridge} from '@components/vueTabs/communityManagementModel';

export type CommunityAvatarEditorBridge = {
  container: HTMLElement,
  clear: () => void
};

export type CommunityManagementBridge = {
  renderAvatar: (options: {
    target: HTMLElement,
    peerId?: PeerId,
    community?: Chat.community | Chat.communityForbidden,
    title?: string,
    size: number
  }) => () => void,
  renderAvatarEditor: (options: {
    target: HTMLElement,
    avatarEdit: AvatarEdit,
    peerId?: PeerId,
    community?: Chat.community | Chat.communityForbidden,
    title?: string,
    hasPreview: boolean
  }) => () => void,
  renderCommunityList: (options: {
    target: HTMLElement,
    communities: Array<Chat.community | Chat.communityForbidden>,
    middleware: Middleware,
    onClick: (community: Chat.community | Chat.communityForbidden) => void
  }) => () => void,
  renderPeerList: <T>(options: {
    target: HTMLElement,
    props: CommunityPeerDialogListProps<T>
  }) => () => void,
  renderPendingRequest: (options: {
    target: HTMLElement,
    request: CommunityPeerRequest,
    disabled: boolean,
    onApply: (request: CommunityPeerRequest, reject: boolean) => void
  }) => () => void,
  createPeerSelector: (
    options: ConstructorParameters<typeof AppSelectPeers>[0]
  ) => AppSelectPeers,
  showPendingUndo: (options: {
    reject: boolean,
    onCommit: () => void,
    onUndo: () => void
  }) => void
};

function mountSolid(target: HTMLElement, factory: () => JSX.Element) {
  target.replaceChildren();
  const dispose = render(factory, target);
  return () => {
    dispose();
    target.replaceChildren();
  };
}

export function createCommunityManagementBridge(): CommunityManagementBridge {
  return {
    renderAvatar(options) {
      return mountSolid(options.target, () => (
        <CommunityAvatar
          peerId={options.peerId}
          community={options.community}
          title={options.title}
          size={options.size}
        />
      ));
    },

    renderAvatarEditor(options) {
      return mountSolid(options.target, () => (
        <CommunityAvatarEditor
          avatarEdit={options.avatarEdit}
          peerId={options.peerId}
          community={options.community}
          title={options.title}
          hasPreview={options.hasPreview}
        />
      ));
    },

    renderCommunityList(options) {
      return mountSolid(options.target, () => (
        <CommunityDialogList
          communities={options.communities}
          middleware={options.middleware}
          onClick={(community) => options.onClick(community)}
        />
      ));
    },

    renderPeerList(options) {
      return mountSolid(options.target, () => (
        <CommunityPeerDialogList {...options.props} />
      ));
    },

    renderPendingRequest(options) {
      return mountSolid(options.target, () => (
        <CommunityPendingRequestRow
          request={options.request}
          disabled={options.disabled}
          onApply={options.onApply}
        />
      ));
    },

    createPeerSelector(options) {
      return new AppSelectPeers(options);
    },

    showPendingUndo(options) {
      const content = document.createElement('span');
      const undo = document.createElement('a');
      undo.href = '#';
      undo.textContent = 'Undo';
      undo.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        options.onUndo();
      });
      content.append(
        i18n(options.reject ? 'Community.RequestDeclined' : 'Community.RequestAdded'),
        ' ',
        undo
      );
      import('@components/toast').then(({toast}) => {
        toast(content, options.onCommit, 3000);
      });
    }
  };
}

export function createCommunityManagementBridgeForTab(
  _tab: CommunityManagementTabBridge
) {
  return createCommunityManagementBridge();
}
