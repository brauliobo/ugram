import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ButtonIcon from '@components/buttonIcon';
import {replaceButtonIcon} from '@components/button';
import appDialogsManager from '@lib/appDialogsManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapEmojiStatus from '@components/wrappers/emojiStatus';
import {makeMediaSize} from '@helpers/mediaSize';
import ReactionElement from '@components/chat/reaction';
import createLockButton from '@components/sidebarLeft/lockButton';
import {useAppSettings} from '@stores/appSettings';
import {openEmojiStatusPicker} from '@components/sidebarLeft/emojiStatusPicker';
import backend from '@backend';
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
    if(isPremium) {
      sidebarHeader.append(statusBtnIcon);
    } else {
      statusBtnIcon.remove();
    }
    if(isUsingPasscode) {
      sidebarHeader.append(lockButton.element);
    } else {
      lockButton.element.remove();
    }
    sidebarHeader.classList.toggle('is-input-the-last-child', !isPremium && !isUsingPasscode);
  };

  const lockButton = createLockButton({
    initialEnabled: passcodeEnabled,
    onVisibilityChange: (enabled) => {
      passcodeEnabled = enabled;
      toggleRightButtons(rootScope.premium, enabled);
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
    const user = apiManagerProxy.getUser(rootScope.myId.toUserId());
    const emojiStatus = user.emoji_status;
    if(!emojiStatus) {
      statusBtnIcon.replaceChildren();
      replaceButtonIcon(statusBtnIcon, 'star').classList.add('identity-circle__content');
      return;
    }
    fireOnNew && ReactionElement.fireAroundAnimation({
      middleware: statusMiddlewareHelper?.get() || sidebar.getMiddleware(),
      reaction: backend.model.input.reaction({
        kind: ReactionKind.CUSTOM_EMOJI,
        documentId: emojiStatus.document_id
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
      rootScope.addEventListener('emoji_status_change', onEmojiStatusChange);
      middleware.onClean(() => {
        rootScope.removeEventListener('emoji_status_change', onEmojiStatusChange);
      });
    } else {
      toggleRightButtons(false, passcodeEnabled);
    }
    appDialogsManager.resizeStoriesList?.();
  };

  appImManager.addEventListener('premium_toggle', onPremium);
  toggleRightButtons(rootScope.premium, passcodeEnabled);
}
