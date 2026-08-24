import {createMemo, createRoot, createSignal, onCleanup, Show} from 'solid-js';
import {Dynamic, render} from 'solid-js/web';
import {IconTsx} from '@components/iconTsx';
import {createUserProfileDialogController} from './userProfileDialogController';
import {
  getUserProfileDialogCapabilities,
  getUserProfileDialogEntries
} from './userProfileDialogModel';
import {
  UserProfileDialogActions,
  UserProfileDialogSections
} from './userProfileDialogSurface';
import styles from './userProfileDialogE2eHarness.module.scss';

const PEER_ID = 42;
const MY_ID = 7;
const LABELS = {
  addContact: 'Add contact',
  block: 'Block user',
  call: 'Call',
  commonGroups: (count) => `${count} groups in common`,
  dataCenter: 'Data center',
  dataCenterValue: (value) => `DC ${value}`,
  edit: 'Edit',
  itemsCount: (count) => `${count} items`,
  message: 'Message',
  more: 'More',
  mute: 'Mute',
  posts: 'Posts',
  report: 'Report',
  share: 'Share contact',
  sharedMedia: 'Shared Media',
  unblock: 'Unblock user',
  unmute: 'Unmute'
};

function PureInfoRow(props) {
  return (<Dynamic
    component={props.onActivate ? 'button' : 'div'}
    type={props.onActivate ? 'button' : undefined}
    class={`${styles.infoRow} ${props.class || ''}`}
    onClick={props.onActivate}
    aria-label={props.onActivate ? props.label : undefined}
  >
    <IconTsx icon={props.icon} class={styles.infoIcon}/>
    <span class={styles.infoCopy}>
      <span class={styles.infoTitle}>{props.label}</span>
      <Show when={props.subtitle !== undefined}><span class={styles.infoSubtitle}>{props.subtitle}</span></Show>
    </span>
    <Show when={props.trailingIcon}><IconTsx icon={props.trailingIcon} class={styles.trailingIcon}/></Show>
  </Dynamic>);
}

function renderPureMenu({anchor, items}) {
  const menu = document.createElement('div');
  menu.className = styles.menu;
  menu.role = 'menu';
  menu.hidden = true;
  const close = ({restoreFocus = false} = {}) => {
    menu.hidden = true;
    if(restoreFocus) {
      anchor.focus();
    }
  };
  const buttons = items().map((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.role = 'menuitem';
    button.textContent = item.label;
    button.addEventListener('click', () => {
      close();
      item.onSelect();
    });
    menu.append(button);
    return button;
  });
  const open = () => {
    menu.hidden = false;
    buttons[0]?.focus();
  };
  const onAnchorClick = () => menu.hidden ? open() : close({restoreFocus: true});
  const onKeyDown = (event) => {
    if(event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close({restoreFocus: true});
    }
  };
  anchor.addEventListener('click', onAnchorClick);
  menu.addEventListener('keydown', onKeyDown);
  anchor.closest('[role="dialog"]').append(menu);
  return () => {
    anchor.removeEventListener('click', onAnchorClick);
    menu.removeEventListener('keydown', onKeyDown);
    menu.remove();
  };
}

export function mountUserProfileDialogE2E() {
  const host = document.createElement('div');
  document.body.append(host);
  const state = {
    actions: [],
    closes: 0
  };

  const dispose = createRoot((disposeRoot) => {
    const [isContact, setIsContact] = createSignal(true);
    const [muted, setMuted] = createSignal(false);
    const [open, setOpen] = createSignal(false);
    const user = {phone: '15551234567', pFlags: {}};
    const fullUser = {
      common_chats_count: 3,
      pFlags: {phone_calls_available: true, stories_pinned_available: true},
      stories: {stories: [{id: 1}]}
    };
    const capabilities = createMemo(() => getUserProfileDialogCapabilities({
      peerId: PEER_ID,
      myId: MY_ID,
      user,
      fullUser,
      isContact: isContact()
    }));
    const entries = getUserProfileDialogEntries({fullUser, mediaCount: 7});
    const close = () => {
      state.closes++;
      setOpen(false);
    };
    const record = (action) => (_peerId, value) => {
      state.actions.push({action, value});
      if(action === 'toggleMute') {
        setMuted(value);
      }
      return Promise.resolve();
    };
    const controller = createUserProfileDialogController({
      peerId: PEER_ID,
      close,
      actions: Object.fromEntries([
        'addContact', 'block', 'call', 'edit', 'message', 'openSection', 'report', 'share', 'toggleMute', 'unblock'
      ].map((action) => [action, record(action)]))
    });
    const onDocumentKeyDown = (event) => {
      if(event.key === 'Escape' && open()) {
        close();
      }
    };
    document.addEventListener('keydown', onDocumentKeyDown);
    onCleanup(() => document.removeEventListener('keydown', onDocumentKeyDown));

    const unmount = render(() => (<Show when={open()}>
      <div class={`popup popup-user-profile active ${styles.popup}`}>
        <div class={`popup-container ${styles.container}`} role="dialog" aria-modal="true" aria-labelledby="profile-e2e-title">
          <button type="button" class={`popup-close ${styles.close}`} aria-label="Close" onClick={close} autofocus>
            <IconTsx icon="close"/>
          </button>
          <header class={styles.header}>
            <div class={styles.avatar}>SS</div>
            <h1 id="profile-e2e-title">Selma Santos</h1>
            <p>last seen recently</p>
          </header>
          <UserProfileDialogActions
            capabilities={capabilities()}
            controller={controller}
            labels={LABELS}
            muted={muted()}
            renderMenu={renderPureMenu}
          />
          <UserProfileDialogSections
            capabilities={capabilities()}
            controller={controller}
            dataCenter={4}
            entries={entries}
            labels={LABELS}
            renderInfoRow={(props) => <PureInfoRow {...props}/>}
          />
        </div>
      </div>
    </Show>), host);

    window.__userProfileDialogE2E = {
      destroy: () => {
        unmount();
        disposeRoot();
        host.remove();
        delete window.__userProfileDialogE2E;
      },
      getState: () => ({
        actions: state.actions.slice(),
        closes: state.closes,
        isContact: isContact(),
        muted: muted(),
        open: open()
      }),
      open: (mode = 'contact') => {
        setIsContact(mode === 'contact');
        setOpen(true);
        queueMicrotask(() => host.querySelector('[aria-label="Close"]')?.focus());
      }
    };

    return window.__userProfileDialogE2E.destroy;
  });

  return dispose;
}
