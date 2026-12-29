import {simulateClickEvent} from '@helpers/dom/clickEvent';
import Icon from '@components/icon';
import {EmoticonsTabStyles} from '@components/emoticonsDropdown/category';
import GroupSetController, {GROUP_SET_CATEGORY_ID} from '@components/emoticonsDropdown/groupSet';
import {
  createGroupSetHeaderButton,
  getGroupSetTitle,
  isGroupSetHidden,
  openGroupSetTab,
  setGroupSetHidden
} from '@components/emoticonsDropdown/groupSetSection';

export function initEmojiGroupSet(tab) {
  tab.groupSetController = new GroupSetController({
    managers: tab.managers,
    listenerSetter: tab.listenerSetter,
    isEmoji: true,
    getPeerId: () => tab.emoticonsDropdown?.chatInput?.chat?.peerId,
    isHidden: (chatId, set) => isGroupSetHidden(chatId, set, true),
    isInstalled: (set) => !!tab.categories[set.id],
    render: (state) => tab.renderGroupSet(state),
    remove: () => {
      const category = tab.categories[GROUP_SET_CATEGORY_ID];
      if(tab.deleteCategory(category)) {
        category.elements.renderer?.middlewareHelper.clean();
      }
    }
  });
  if(!tab.isStandalone) {
    tab.listenerSetter.add(tab.emoticonsDropdown)('opened', () => tab.groupSetController.update());
    tab.groupSetController.update();
  }
}

export function onEmojiPeerChanged(tab) {
  if(!tab.groupSetController) {
    return;
  }
  tab.groupSetController.clear();
  if(tab.emoticonsDropdown?.isActive()) {
    tab.groupSetController.update();
  }
}

export function scrollToEmojiGroupSet(tab) {
  const menuTab = tab.categories[GROUP_SET_CATEGORY_ID]?.elements.menuTab;
  if(menuTab) {
    simulateClickEvent(menuTab);
  }
}

export function repositionEmojiGroupSet(tab) {
  const category = tab.categories[GROUP_SET_CATEGORY_ID];
  if(category && tab.groupSetHidden) {
    tab.positionCategory(category, false);
  }
}

export function renderEmojiGroupSet(tab, state) {
  const {set, canEdit, hidden} = state;
  tab.groupSetHidden = hidden;
  const chatId = tab.groupSetController.getCurrentChatId();
  const category = set ?
    tab.renderEmojiSet(set, !hidden, true) :
    tab.createCategory({
      id: GROUP_SET_CATEGORY_ID,
      title: getGroupSetTitle(undefined, true),
      styles: EmoticonsTabStyles.Emoji
    });
  if(!set) {
    tab.positionCategory(category, true);
    category.elements.container.classList.remove('hide');
    category.elements.menuTab.append(Icon('smile'));
  }
  category.elements.title.append(createGroupSetHeaderButton({
    canEdit,
    hidden,
    isEmoji: true,
    onClick: () => {
      if(canEdit) {
        openGroupSetTab(chatId, true);
        return;
      }
      setGroupSetHidden(chatId, set, true, !hidden);
      tab.groupSetController.update().then(() => {
        if(hidden) {
          tab.scrollToGroupSet();
        }
      });
    }
  }));
}
