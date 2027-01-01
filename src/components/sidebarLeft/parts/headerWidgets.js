import appImManager from '@lib/appImManager';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ButtonIcon from '@components/buttonIcon';
import {replaceButtonIcon} from '@components/button';
import appDialogsManager from '@lib/appDialogsManager';
import wrapEmojiStatus from '@components/wrappers/emojiStatus';
import {makeMediaSize} from '@helpers/mediaSize';
import ReactionElement from '@components/chat/reaction';
import createLockButton from '@components/sidebarLeft/lockButton';
import {useAppSettings} from '@stores/appSettings';
import {openEmojiStatusPicker} from '@components/sidebarLeft/emojiStatusPicker';
import backend, {BACKEND_EVENTS} from '@backend';
import {ReactionKind} from '@backend/model';

export function setupHeaderWidgets(sidebar, sidebarHeader) {
  let statusMiddlewareHelper;
  let fireOnNew;
  const premiumMiddlewareHelper = sidebar.getMiddleware().create();
  const statusBtnIcon = ButtonIcon(' sidebar-emoji-status', {noRipple: true});
  statusBtnIcon.classList.add('identity-circle');
  const [appSettings] = useAppSettings();
  let passcodeEnabled = !!appSettings.passcode?.enabled;

  const toggleRightButtons = (isPremium, isUsingPasscode) => {
    const showStatus = isPremium && backend.supports('users.emojiStatus');
    if(showStatus) {
      sidebarHeader.append(statusBtnIcon);
    } else {
      statusBtnIcon.remove();
    }
    if(isUsingPasscode) {
      sidebarHeader.append(lockButton.element);
    } else {
      lockButton.element.remove();
    }
    sidebarHeader.classList.toggle('is-input-the-last-child', !showStatus && !isUsingPasscode);
  };

  const lockButton = createLockButton({
    initialEnabled: passcodeEnabled,
    onVisibilityChange: (enabled) => {
      passcodeEnabled = enabled;
      toggleRightButtons(backend.supports('session.premium') && backend.session.peekPremium(), enabled);
    }
  });

  attachClickEvent(statusBtnIcon, () => {
    openEmojiStatusPicker({
      anchorElement: statusBtnIcon,
      onChosen: () => {
        fireOnNew = true;
      }
    });
  });

  const wrapStatus = async(middleware) => {
    const user = backend.peers.peek(backend.session.peekMyId());
    const emojiStatus = backend.model.peer.emojiStatus(user);
    if(!emojiStatus) {
      statusBtnIcon.replaceChildren();
      replaceButtonIcon(statusBtnIcon, 'star').classList.add('identity-circle__content');
      return;
    }
    fireOnNew && ReactionElement.fireAroundAnimation({
      middleware: statusMiddlewareHelper?.get() || sidebar.getMiddleware(),
      reaction: backend.model.input.reaction({
        kind: ReactionKind.CUSTOM_EMOJI,
        documentId: backend.model.media.customEmojiId(emojiStatus)
      }),
      sizes: {
        genericEffect: 26,
        genericEffectSize: 100,
        size: 22 + 18,
        effectSize: 80
      },
      stickerContainer: statusBtnIcon,
      cache: statusBtnIcon,
      textColor: 'primary-color'
    });
    fireOnNew = false;
    const container = await wrapEmojiStatus({
      wrapOptions: {middleware},
      emojiStatus,
      size: makeMediaSize(24, 24)
    });
    if(!middleware()) {
      return;
    }
    container.classList.replace('emoji-status', 'sidebar-emoji-status-emoji');
    container.classList.add('identity-circle__content');
    statusBtnIcon.replaceChildren(container);
  };

  const onPremium = async(isPremium) => {
    premiumMiddlewareHelper.clean();
    const middleware = premiumMiddlewareHelper.get();
    if(isPremium) {
      await wrapStatus((statusMiddlewareHelper = middleware.create()).get());
      if(!middleware()) {
        return;
      }
      toggleRightButtons(true, passcodeEnabled);
      const onEmojiStatusChange = () => {
        const oldStatusMiddlewareHelper = statusMiddlewareHelper;
        wrapStatus((statusMiddlewareHelper = middleware.create()).get())
          .finally(() => {
            oldStatusMiddlewareHelper.destroy();
          });
      };
      middleware.onClean(backend.events.on(BACKEND_EVENTS.EMOJI_STATUS_CHANGE, onEmojiStatusChange));
    } else {
      toggleRightButtons(false, passcodeEnabled);
    }
    appDialogsManager.resizeStoriesList?.();
  };

  appImManager.addEventListener('premium_toggle', onPremium);
  toggleRightButtons(backend.supports('session.premium') && backend.session.peekPremium(), passcodeEnabled);
}
