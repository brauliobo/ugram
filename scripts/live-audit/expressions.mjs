import {
  DEFAULT_MUTATION_WINDOW_MS,
  EXPECTED_SETTINGS_SUBTABS,
  GEOMETRY_CONTROL_SELECTORS
} from './evaluators.mjs';

export function buildGeometryAuditExpression() {
  const selectorsJson = JSON.stringify(GEOMETRY_CONTROL_SELECTORS);
  return `(() => {
    const selectors = ${selectorsJson};
    const viewport = {width: window.innerWidth, height: window.innerHeight};
    const results = [];

    function isElementVisible(el) {
      const style = window.getComputedStyle(el);
      if(style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
        return false;
      }
      if(el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true' || el.classList.contains('hide')) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      if(rect.width < 1 || rect.height < 1) {
        return false;
      }
      let cur = el.parentElement;
      while(cur && cur !== document.documentElement) {
        const cs = window.getComputedStyle(cur);
        if(cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
          return false;
        }
        const oy = cs.overflowY;
        if((oy === 'auto' || oy === 'scroll')) {
          const cr = cur.getBoundingClientRect();
          if(rect.bottom <= cr.top + 1 || rect.top >= cr.bottom - 1) {
            return false;
          }
        }
        cur = cur.parentElement;
      }
      return true;
    }

    function findClipAncestor(el) {
      let cur = el.parentElement;
      while(cur && cur !== document.documentElement) {
        const cs = window.getComputedStyle(cur);
        const clipX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
        const clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
        if(clipX || clipY) {
          const r = cur.getBoundingClientRect();
          return {
            tag:   cur.tagName.toLowerCase(),
            id:    cur.id || '',
            cls:   typeof cur.className === 'string' ? cur.className : '',
            clipX,
            clipY,
            rect:  {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height}
          };
        }
        cur = cur.parentElement;
      }
      return null;
    }

    for(const selector of selectors) {
      const nodes = document.querySelectorAll(selector);
      for(const el of nodes) {
        if(!isElementVisible(el)) {
          continue;
        }
        const r = el.getBoundingClientRect();
        results.push({
          selector,
          label:        (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim().slice(0, 60),
          rect:         {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height},
          viewport,
          clipAncestor: findClipAncestor(el)
        });
      }
    }

    return results;
  })()`;
}

export function buildLayoutSanityExpression() {
  return `(async() => {
    const toRect = (el) => {
      if(!el) return null;
      const r = el.getBoundingClientRect();
      return {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height};
    };

    const isVisible = (el) => {
      if(!el) return false;
      const cs = window.getComputedStyle(el);
      if(cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const archiveEl = document.querySelector('archive-dialog');
    const archiveDialogVisible = isVisible(archiveEl);
    let showArchiveInChatList = null;
    let archivedDialogCount = 0;

    try {
      const state = await window.rootScope?.managers?.appStateManager?.getState?.();
      if(state?.settings && typeof state.settings.showArchiveInChatList === 'boolean') {
        showArchiveInChatList = state.settings.showArchiveInChatList;
      }
    } catch(error) {}

    try {
      const archived = await window.rootScope?.managers?.appMessagesManager?.getDialogs?.({folderId: 1, limit: 1});
      if(Array.isArray(archived?.dialogs)) {
        archivedDialogCount = archived.dialogs.length;
      }
    } catch(error) {}

    return {
      viewport:             {width: window.innerWidth, height: window.innerHeight},
      storiesRailCount:     document.querySelectorAll('.stories-rail > *').length,
      storiesList:          toRect(document.querySelector('.stories-list')),
      archiveDialogVisible,
      archiveTitle:         toRect(archiveEl?.querySelector?.('.row-title-row')),
      archiveSubtitle:      toRect(archiveEl?.querySelector?.('.row-subtitle-row')),
      showArchiveInChatList,
      archivedDialogCount,
      multimodalBar:        toRect(document.querySelector('#ugram-multimodal-bar')),
      windowControls:       toRect(document.querySelector('#ugram-window-controls')),
      pageChats:            toRect(document.querySelector('#page-chats'))
    };
  })()`;
}

export function buildMutationLoopExpression(windowMs) {
  return `(async() => {
    const windowMs = ${Number(windowMs) || DEFAULT_MUTATION_WINDOW_MS};
    const chatlist = document.querySelector('#chatlist-container ul.chatlist');
    const bubbles = document.querySelector('#column-center .bubbles-inner');
    let chatlistMutations = 0;
    let bubblesMutations = 0;
    let observedContainers = 0;

    const observers = [];
    if(chatlist) {
      observedContainers++;
      const obs = new MutationObserver((records) => {
        for(const rec of records) {
          if(rec.type === 'childList') chatlistMutations++;
        }
      });
      obs.observe(chatlist, {childList: true, subtree: true});
      observers.push(obs);
    }

    if(bubbles) {
      observedContainers++;
      const obs = new MutationObserver((records) => {
        for(const rec of records) {
          if(rec.type === 'childList') bubblesMutations++;
        }
      });
      obs.observe(bubbles, {childList: true, subtree: true});
      observers.push(obs);
    }

    await new Promise((resolve) => setTimeout(resolve, windowMs));
    for(const obs of observers) obs.disconnect();

    return {
      windowMs,
      observedContainers,
      chatlistMutations,
      bubblesMutations
    };
  })()`;
}

export function buildNavigationSweepExpression() {
  const settingsNamesJson = JSON.stringify(EXPECTED_SETTINGS_SUBTABS);
  return `(async() => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const expectedSettings = ${settingsNamesJson};

    const getVisibleLeftTextLen = () => {
      const activeTabs = Array.from(document.querySelectorAll('#column-left .tabs-tab.active'));
      const target = activeTabs[activeTabs.length - 1] || document.querySelector('#column-left');
      return (target?.innerText || '').trim().length;
    };

    const findBottomButton = (name) => {
      const btns = Array.from(document.querySelectorAll('.ugram-sidebar-bottom-bar button'));
      return btns.find((b) =>
        (b.getAttribute('aria-label') || '').trim().toLowerCase() === name.toLowerCase() ||
        (b.getAttribute('title') || '').trim().toLowerCase() === name.toLowerCase()
      ) || null;
    };

    const clickBackInLeftColumn = async() => {
      const activeTabs = Array.from(document.querySelectorAll('#column-left .tabs-tab.active'));
      const topTab = activeTabs[activeTabs.length - 1];
      const backBtn = topTab?.querySelector?.('.sidebar-back-button, .btn-icon.tgico-left, .sidebar-close-button') ||
        document.querySelector('#column-left .tabs-tab.active .sidebar-back-button');
      if(backBtn) {
        backBtn.click();
        await wait(180);
        return true;
      }
      return false;
    };

    const bottomTabs = [];
    const moreMenu = {opened: false, itemCount: 0, closedCleanly: false};
    const settingsSubtabs = [];
    const folders = {ok: true, count: 0, switched: false, reason: ''};
    const search = {ok: true, reason: ''};
    const profileSidebar = {ok: false, skipped: false, reason: ''};

    try {
      const waitFor = async(predicate, timeoutMs = 800, stepMs = 40) => {
        const deadline = Date.now() + timeoutMs;
        while(Date.now() < deadline) {
          if(predicate()) return true;
          await wait(stepMs);
        }
        return predicate();
      };

      for(const name of ['Contacts', 'Calls', 'Settings', 'Chats']) {
        const btn = findBottomButton(name);
        if(!btn) {
          bottomTabs.push({name, found: false, selected: false, hasContent: false});
          continue;
        }
        btn.click();
        const selected = await waitFor(() => btn.classList.contains('is-selected'), 800);
        await wait(120);
        const textLen = getVisibleLeftTextLen();
        bottomTabs.push({name, found: true, selected, hasContent: textLen > 0, textLen});
      }

      const moreBtn = findBottomButton('More');
      if(moreBtn) {
        moreBtn.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
        moreBtn.click();
        const openedMenu = await waitFor(() => Boolean(document.querySelector('.btn-menu.active')), 500);
        const activeMenu = document.querySelector('.btn-menu.active');
        const items = activeMenu ? activeMenu.querySelectorAll('.btn-menu-item') : [];
        moreMenu.opened = openedMenu;
        moreMenu.itemCount = items.length;
        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        await wait(160);
        if(document.querySelector('.btn-menu.active')) {
          moreBtn.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
          moreBtn.click();
          await wait(160);
        }
        moreMenu.closedCleanly = !document.querySelector('.btn-menu.active');
      }

      const settingsBtn = findBottomButton('Settings');
      if(settingsBtn) {
        settingsBtn.click();
        await wait(250);

        for(const tabName of expectedSettings) {
          const activeTabs = Array.from(document.querySelectorAll('#column-left .tabs-tab.active'));
          const settingsTabEl = activeTabs[activeTabs.length - 1] || document.querySelector('#column-left');
          const candidates = Array.from(settingsTabEl.querySelectorAll('.row, button, .btn-menu-item'));
          const needle = tabName.toLowerCase();
          const row = candidates.find((el) => {
            const titleEl = el.querySelector?.('.row-title') || el;
            const txt = (titleEl.textContent || '').trim().toLowerCase();
            return txt === needle || txt.startsWith(needle);
          });

          if(!row) {
            settingsSubtabs.push({name: tabName, found: false, hasContent: false});
            continue;
          }

          row.click();
          await wait(240);
          const contentLen = getVisibleLeftTextLen();
          settingsSubtabs.push({name: tabName, found: true, hasContent: contentLen > 0, contentLen});

          await clickBackInLeftColumn();
          await wait(120);
        }
      } else {
        for(const tabName of expectedSettings) {
          settingsSubtabs.push({name: tabName, found: false, hasContent: false});
        }
      }

      const chatsBtn = findBottomButton('Chats');
      if(chatsBtn) {
        chatsBtn.click();
        await wait(220);
      }

      const folderItems = Array.from(document.querySelectorAll('#folders-sidebar .folders-sidebar__folder-item'));
      folders.count = folderItems.length;
      if(folderItems.length >= 2) {
        const allChatsItem = folderItems[0];
        const secondFolder = folderItems[1];
        secondFolder.click();
        await wait(200);
        folders.switched = true;
        allChatsItem.click();
        await wait(200);
        folders.ok = true;
      } else {
        folders.ok = true;
      }

      const searchInput = document.querySelector('#column-left .input-search-input');
      if(!searchInput) {
        search.ok = false;
        search.reason = 'Search input not found';
      } else {
        searchInput.focus();
        searchInput.dispatchEvent(new Event('focus', {bubbles: true}));
        await wait(220);
        const closeSearchBtn = document.querySelector('#column-left .sidebar-header .sidebar-back-button, #column-left .input-search-clear');
        if(closeSearchBtn) {
          closeSearchBtn.click();
        } else {
          searchInput.blur();
          document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        }
        await wait(200);
        search.ok = true;
      }

      const chatInfo = document.querySelector('#column-center .topbar .person, #column-center .topbar .chat-info, #column-center .chat-info');
      const rightCol = document.querySelector('#column-right');
      if(!chatInfo || !rightCol) {
        profileSidebar.skipped = true;
        profileSidebar.ok = true;
        profileSidebar.reason = 'No active chat open in #column-center';
      } else {
        const wasOpen = document.body.classList.contains('is-right-column-shown') || rightCol.classList.contains('active');
        if(!wasOpen) {
          chatInfo.click();
          await waitFor(() =>
            (document.body.classList.contains('is-right-column-shown') || rightCol.classList.contains('active')) &&
            (rightCol.innerText || '').trim().length > 0,
          1000);
        }
        const rightTextLen = (rightCol.innerText || '').trim().length;
        const isShown = document.body.classList.contains('is-right-column-shown') || rightCol.classList.contains('active') || rightTextLen > 0;
        if(!wasOpen) {
          const closeRightBtn = rightCol.querySelector('.sidebar-close-button, .sidebar-header .btn-icon');
          if(closeRightBtn) {
            closeRightBtn.click();
            await wait(220);
          } else {
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
            await wait(220);
          }
        }
        profileSidebar.ok = isShown && rightTextLen > 0;
        if(!profileSidebar.ok) {
          profileSidebar.reason = 'Right profile sidebar did not render content';
        }
      }
    } finally {
      const chatsBtn = findBottomButton('Chats');
      if(chatsBtn && !chatsBtn.classList.contains('is-selected')) {
        chatsBtn.click();
        await wait(150);
      }
    }

    return {
      bottomTabs,
      moreMenu,
      settingsSubtabs,
      folders,
      search,
      profileSidebar
    };
  })()`;
}

export function buildSavedMessagesE2EExpression(ts) {
  const initialText = `[Ugram Live Audit ${ts}]`;
  const editedText = `[Ugram Live Audit ${ts} edited]`;
  return `(async() => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const myId = window.rootScope?.myId;
    if(!myId) {
      return {myId: null, error: 'Not signed in: window.rootScope.myId is missing'};
    }

    const managers = window.rootScope?.managers;
    if(!managers?.appMessagesManager) {
      return {myId, error: 'appMessagesManager is not available'};
    }

    let openedSavedMessages = false;
    if(window.__ugram?.telegram?.openPeer) {
      await window.__ugram.telegram.openPeer(myId);
      openedSavedMessages = true;
    } else if(window.appImManager?.setInnerPeer) {
      await window.appImManager.setInnerPeer({peerId: myId});
      openedSavedMessages = true;
    }
    await wait(350);

    const initialText = ${JSON.stringify(initialText)};
    const editedText = ${JSON.stringify(editedText)};

    await managers.appMessagesManager.sendText({peerId: myId, text: initialText});

    const findMessageByText = async(needle, attempts = 15) => {
      for(let i = 0; i < attempts; ++i) {
        const history = await managers.appMessagesManager.getHistory({peerId: myId, offsetId: 0, limit: 10});
        const list = Array.isArray(history?.history) ? history.history : [];
        for(const item of list) {
          const mid = typeof item === 'number' ? item : item?.mid;
          const msg = typeof item === 'object' && item?.message !== undefined
            ? item
            : (mid ? await managers.appMessagesManager.getMessageByPeer(myId, mid) : null);
          if(msg && String(msg.message || '') === needle) {
            return msg;
          }
        }
        await wait(250);
      }
      return null;
    };

    const sentMsg = await findMessageByText(initialText);
    if(!sentMsg) {
      return {myId, openedSavedMessages, sentVerified: false, editedVerified: false, deletedVerified: false};
    }

    await managers.appMessagesManager.editMessage(sentMsg, editedText);
    const editedMsg = await findMessageByText(editedText);
    const editedVerified = Boolean(editedMsg && editedMsg.mid === sentMsg.mid);

    await managers.appMessagesManager.deleteMessages(myId, [sentMsg.mid], true);

    let deletedVerified = false;
    for(let i = 0; i < 15; ++i) {
      const stillThere = await managers.appMessagesManager.getMessageByPeer(myId, sentMsg.mid);
      if(!stillThere) {
        deletedVerified = true;
        break;
      }
      await wait(250);
    }

    return {
      myId,
      mid:                 sentMsg.mid,
      openedSavedMessages,
      sentVerified:        true,
      editedVerified,
      deletedVerified
    };
  })()`;
}
