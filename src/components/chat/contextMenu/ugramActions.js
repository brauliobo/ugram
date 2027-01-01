import ButtonMenu from '@components/buttonMenu';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import {toastNew} from '@components/toast';
import filterAsync from '@helpers/array/filterAsync';
import {showUgramMessageHistoryPopup} from '@components/chat/ugramHistory';
import {buildMessageShotFilename, copyMessageShot, downloadMessageShot} from '@/ugram/features/messageShot';
import {shareTelegramMessageTo} from '@/ugram/multimodal/telegramBridge';
import backend from '@backend';

const SHARE_BRIDGE_TARGETS = [
  {target: 'x', text: 'Ugram.Bridge.ShareToX'},
  {target: 'whatsapp', text: 'Ugram.Bridge.ShareToWhatsApp'},
  {target: 'reddit', text: 'Ugram.Bridge.ShareToReddit'}
];

export function canCreateMessageShot(ctx) {
  return !ctx.noForwards && !!ctx.bubble && !ctx.isTextSelected;
}

export function canShareToBridge(ctx) {
  return !ctx.noForwards && !!ctx.message;
}

export async function hasUgramMessageHistory(ctx) {
  if(!ctx.message || !backend.supports('localHistory')) {
    return false;
  }
  const mid = ctx.isTargetAGroupedItem ? ctx.mid : backend.model.message.id(ctx.message);
  return Boolean(await backend.localHistory.hasMessageHistory(ctx.messagePeerId, mid));
}

export function onUgramHistoryClick(ctx) {
  showUgramMessageHistoryPopup({
    peerId: ctx.messagePeerId,
    mid: ctx.isTargetAGroupedItem ? ctx.mid : backend.model.message.id(ctx.message)
  });
}

export async function onCopyMessageShotClick(ctx) {
  const bubble = ctx.bubble;
  try {
    await copyMessageShot(bubble);
    toastNew({langPackKey: 'Ugram.MessageShot.Copied'});
  } catch(error) {
    toastNew({langPackKey: 'Ugram.MessageShot.Failed'});
    return false;
  }
}

export async function onSaveMessageShotClick(ctx) {
  const bubble = ctx.bubble;
  const peerId = ctx.messagePeerId;
  const mid = ctx.isTargetAGroupedItem ? ctx.mid : backend.model.message.id(ctx.message);
  try {
    await downloadMessageShot(bubble, buildMessageShotFilename(peerId, mid));
  } catch(error) {
    toastNew({langPackKey: 'Ugram.MessageShot.Failed'});
    return false;
  }
}

export async function onShareToBridgeTargetClick(ctx, target) {
  const message = ctx.message;
  const peerId = ctx.messagePeerId;
  const selectedText = ctx.isTextSelected ? (window.getSelection?.()?.toString?.() || '') : '';
  const linkUrl = ctx.isAnchorTarget ? ctx.target?.href : undefined;
  try {
    await shareTelegramMessageTo(target, {
      message,
      peerId,
      selectedText,
      linkUrl
    });
  } catch(error) {
    console.warn('Failed to share Telegram message via bridge:', error);
  }
}

export function getShareToSubmenuButtons(ctx) {
  return SHARE_BRIDGE_TARGETS.map(({target, text}) => ({
    icon: 'forward',
    text,
    onClick: () => ctx.onShareToBridgeTargetClick(target),
    verify: () => canShareToBridge(ctx)
  }));
}

export function getUgramSubmenuButtons(ctx) {
  return [
    {
      icon: 'copy',
      text: 'Ugram.MessageShot.Copy',
      onClick: ctx.onCopyMessageShotClick,
      verify: () => canCreateMessageShot(ctx)
    },
    {
      icon: 'download',
      text: 'Ugram.MessageShot.Save',
      onClick: ctx.onSaveMessageShotClick,
      verify: () => canCreateMessageShot(ctx)
    },
    {
      icon: 'recent',
      text: 'Ugram.History.Show',
      onClick: ctx.onUgramHistoryClick,
      verify: () => hasUgramMessageHistory(ctx)
    }
  ];
}

export async function createShareToSubmenu(ctx, {middleware}) {
  const buttons = getShareToSubmenuButtons(ctx);
  const filteredButtons = await filterAsync(buttons, (button) => button.verify?.() ?? true);
  if(!middleware() || !filteredButtons.length) {
    return;
  }
  const menu = await ButtonMenu({buttons: filteredButtons});
  menu.classList.add('chat-contextmenu-submenu');
  return menu;
}

export async function createUgramSubmenu(ctx, {middleware}) {
  const buttons = getUgramSubmenuButtons(ctx);
  const filteredButtons = await filterAsync(buttons, (button) => button.verify?.() ?? true);
  if(!middleware() || !filteredButtons.length) {
    return;
  }
  const menu = await ButtonMenu({buttons: filteredButtons});
  menu.classList.add('chat-contextmenu-submenu');
  return menu;
}

export function createShareToSubmenuTrigger(ctx) {
  return createSubmenuTrigger({
    options: {
      icon: 'forward',
      text: 'ShareTo',
      localName: 'shareTo',
      verify: () => canShareToBridge(ctx)
    },
    createSubmenu: ctx.createShareToSubmenu
  });
}

export function createUgramSubmenuTrigger(ctx) {
  return createSubmenuTrigger({
    options: {
      icon: 'more',
      text: 'Ugram.Settings.Title',
      localName: 'ugramMore',
      verify: async() => {
        if(canCreateMessageShot(ctx)) {
          return true;
        }
        return hasUgramMessageHistory(ctx);
      }
    },
    createSubmenu: ctx.createUgramSubmenu
  });
}
