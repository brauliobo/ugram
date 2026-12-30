import {expect, initializeE2ELocale, test} from './fixtures';

test.use({serviceWorkers: 'block'});

async function gotoHarness(page, viewport = {width: 1280, height: 800}) {
  await page.setViewportSize(viewport);
  await page.goto('/e2e/anonymizedApp.html', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => document.styleSheets.length > 0);
  await initializeE2ELocale(page);
  await page.evaluate(async() => {
    const {applyInterfaceScale} = await import('/src/helpers/interfaceAppearance.js');
    applyInterfaceScale({defaultInterfaceScale: true, interfaceScale: 100});
    document.body.classList.add('night', 'animation-level-2');
    document.documentElement.classList.add('is-ugram-ux-swift');
    document.getElementById('e2e-root').replaceChildren();
  });
}

test('1. chatlist virtualized rows & collapsed archive bar rescale cleanly across zoom levels', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  const result = await page.evaluate(async() => {
    const {
      ANONYMIZED_DATASET,
      createAnonymizedManagers,
      auditNoSiblingOverlap,
      auditNoVisibleEmptyBadges,
      auditNoMissingGlyphs
    } = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {default: VerticalVirtualList} = await import('/src/components/verticalVirtualList.js');
    const {applyInterfaceScale} = await import('/src/helpers/interfaceAppearance.js');
    const {FOLDER_ID_ALL} = await import('/src/lib/appManagers/constants.js');
    const {default: Icon} = await import('/src/components/icon.js');

    const managers = createAnonymizedManagers(ANONYMIZED_DATASET);
    const {dialogs} = await managers.dialogsStorage.getDialogs({filterId: FOLDER_ID_ALL});

    const host = document.createElement('div');
    host.className = 'scrollable scrollable-y';
    host.style.cssText = 'position:relative;width:320px;height:520px;overflow-y:auto;background:var(--surface-color);';

    const items = [
      {kind: 'archive', id: 'archive', unread: 42},
      ...dialogs.map((dialog) => ({kind: 'dialog', id: String(dialog.peerId), dialog}))
    ];

    const vlist = VerticalVirtualList({
      class: 'chatlist',
      list: items,
      itemHeight: 62,
      scrollableHost: host,
      getFirstItemHeight: (first) => first?.kind === 'archive' ? 32 : undefined,
      getItemRenderKey: ({item}) => item.id,
      ListItem: ({item}) => {
        const li = document.createElement('li');
        li.style.position = 'absolute';
        li.style.left = '0';
        li.style.right = '0';
        li.style.boxSizing = 'border-box';

        if(item.kind === 'archive') {
          const archiveEl = document.createElement('archive-dialog');
          archiveEl.className = 'row no-wrap row-with-padding chatlist-chat';
          archiveEl.style.position = 'absolute';
          archiveEl.style.left = '0';
          archiveEl.style.right = '0';
          archiveEl.style.boxSizing = 'border-box';
          const surface = document.createElement('div');
          surface.className = 'archive-dialog-surface is-collapsed';
          surface.style.cssText = 'display:flex;align-items:center;gap:var(--ds-space-2);width:100%;height:100%;';
          const icon = Icon('archive');
          const label = document.createElement('span');
          label.className = 'archive-dialog-title row-title no-wrap';
          label.textContent = 'Archived Chats';
          const badge = document.createElement('span');
          badge.className = 'archive-dialog-unread-badge badge identity-circle badge-18 badge-gray';
          badge.textContent = String(item.unread);
          surface.append(icon, label, badge);
          archiveEl.append(surface);
          return archiveEl;
        }

        const peer = managers.appPeersManager.getPeer(item.dialog.peerId);
        const title = peer?.title || [peer?.first_name, peer?.last_name].filter(Boolean).join(' ') || 'Chat';
        li.className = 'row no-wrap row-with-padding chatlist-chat';
        li.style.height = 'calc(3.875rem)';
        li.style.display = 'flex';
        li.style.alignItems = 'center';
        li.style.padding = '0 var(--ds-space-3)';
        li.style.gap = 'var(--ds-space-2-5)';

        const avatar = document.createElement('div');
        avatar.className = 'avatar avatar-44 identity-circle avatar-gradient';
        avatar.style.cssText = 'width:2.75rem;height:2.75rem;flex:0 0 2.75rem;';
        const abbr = document.createElement('span');
        abbr.className = 'avatar-abbreviation identity-circle__content';
        abbr.textContent = title.slice(0, 2).toUpperCase();
        avatar.append(abbr);

        const body = document.createElement('div');
        body.style.cssText = 'min-width:0;flex:1;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;';
        const titleEl = document.createElement('span');
        titleEl.className = 'user-title';
        titleEl.textContent = title;
        body.append(titleEl);

        const badge = document.createElement('span');
        badge.className = 'badge badge-20 badge-primary';
        if(item.dialog.unread_count > 0) {
          badge.textContent = String(item.dialog.unread_count);
        } else {
          badge.classList.add('is-badge-empty');
        }
        body.append(badge);

        li.append(avatar, body);
        return li;
      }
    });

    host.append(vlist);
    document.getElementById('e2e-root').append(host);

    const measure = () => {
      const rows = Array.from(vlist.children).sort(
        (a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)
      );
      const archiveRect = rows[0].getBoundingClientRect();
      const firstDialogRect = rows[1].getBoundingClientRect();
      const archiveGap = Math.abs(firstDialogRect.top - archiveRect.bottom);
      return {
        rowCount: rows.length,
        archiveHeight: archiveRect.height,
        firstDialogTop: parseFloat(rows[1].style.top),
        secondDialogTop: parseFloat(rows[2].style.top),
        archiveGap,
        overlap: auditNoSiblingOverlap(rows, 1),
        emptyBadges: auditNoVisibleEmptyBadges(host),
        missingGlyphs: auditNoMissingGlyphs(host)
      };
    };

    const scales = [100, 125, 150, 100];
    const snapshots = [];
    for(const scale of scales) {
      applyInterfaceScale({defaultInterfaceScale: scale === 100, interfaceScale: scale});
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      snapshots.push({scale, ...measure()});
    }
    return snapshots;
  });

  for(const snap of result) {
    expect(snap.rowCount).toBeGreaterThanOrEqual(6);
    expect(snap.archiveGap, `scale ${snap.scale}% archive->dialog gap`).toBeLessThanOrEqual(1);
    expect(snap.overlap.ok, `scale ${snap.scale}% overlap: ${JSON.stringify(snap.overlap.violations)}`).toBe(true);
    expect(snap.emptyBadges.ok, `scale ${snap.scale}% empty badges: ${JSON.stringify(snap.emptyBadges.violations)}`).toBe(true);
    expect(snap.missingGlyphs.ok, `scale ${snap.scale}% missing glyphs: ${JSON.stringify(snap.missingGlyphs.violations)}`).toBe(true);
  }
  expect(result[0].firstDialogTop).toBe(32);
  expect(result[0].secondDialogTop).toBe(94);
  expect(result[1].firstDialogTop).toBe(40);
  expect(result[1].secondDialogTop).toBe(118);
  expect(result[2].firstDialogTop).toBe(48);
  expect(result[2].secondDialogTop).toBe(141);
  expect(result[3].firstDialogTop).toBe(32);
  expect(runtimeErrors).toEqual([]);
});

test('2. forum topics bar renders 5 anonymized topics with zero overlap in top and left rail modes', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  await page.evaluate(async() => {
    localStorage.removeItem('ugram:topicsBarMode');
    const {
      ANONYMIZED_DATASET,
      FORUM_PEER_ID,
      createAnonymizedManagers
    } = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {default: ChatTopicsBar} = await import('/src/components/chat/topicsBar.js');
    const {ChatType} = await import('/src/components/chat/chatType.js');
    const {default: apiManagerProxy} = await import('/src/lib/apiManagerProxy.js');

    const managers = createAnonymizedManagers(ANONYMIZED_DATASET);
    managers.seedStores();

    // Stub isForum for the anonymized forum peer in this offline harness
    apiManagerProxy.isForum = (peerId) => Number(peerId) === FORUM_PEER_ID;

    const chatEl = document.createElement('div');
    chatEl.className = 'chat';
    chatEl.style.cssText = 'position:relative;width:720px;height:560px;overflow:hidden;background:var(--background-color);--chat-topbar-height:3.5rem;';

    const topbar = document.createElement('div');
    topbar.className = 'topbar';
    topbar.style.cssText = 'position:relative;height:var(--chat-topbar-height);width:100%;background:var(--surface-color);z-index:4;box-sizing:border-box;';
    topbar.textContent = 'Knowledge Base';

    const floatingPlates = document.createElement('div');
    floatingPlates.className = 'topbar-floating-plates';
    floatingPlates.style.cssText = 'position:relative;height:44px;width:100%;background:var(--surface-color);box-sizing:border-box;';
    floatingPlates.textContent = 'Pinned: Reading list';

    const bubbles = document.createElement('div');
    bubbles.className = 'bubbles';
    bubbles.style.cssText = 'position:relative;height:360px;width:100%;box-sizing:border-box;';
    bubbles.textContent = 'Messages pane';

    chatEl.append(topbar, floatingPlates, bubbles);
    document.getElementById('e2e-root').append(chatEl);

    const peerCalls = [];
    const fakeChat = {
      container: chatEl,
      type: ChatType.Chat,
      isPreview: false,
      appImManager: {
        setInnerPeer: (args) => {
          peerCalls.push(args);
          bar.setPeer(args.peerId, args.threadId);
        }
      }
    };

    const bar = new ChatTopicsBar(fakeChat, managers);
    chatEl.append(bar.container);
    bar.setPeer(FORUM_PEER_ID, undefined);
    await bar.render();

    window.__topicsBarE2E = {bar, chatEl, topbar, floatingPlates, bubbles, peerCalls, FORUM_PEER_ID};
  });

  await expect(page.getByTestId('chat-topics-bar')).toBeVisible();

  const topState = await page.evaluate(async() => {
    const {auditNoMissingGlyphs, auditNoSiblingOverlap} = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {bar, chatEl, topbar, floatingPlates} = window.__topicsBarE2E;
    const tabs = Array.from(bar.scroll.querySelectorAll('button'));
    return {
      tabCount: tabs.length,
      labels: tabs.map((t) => t.textContent.trim()),
      hasTopClass: chatEl.classList.contains('has-topics-bar-top'),
      missingGlyphs: auditNoMissingGlyphs(chatEl),
      topbarOverlap: auditNoSiblingOverlap([topbar, bar.container], 1),
      platesOverlap: auditNoSiblingOverlap([bar.container, floatingPlates], 1)
    };
  });

  expect(topState.tabCount).toBe(6); // All Messages + 5 topics
  expect(topState.hasTopClass).toBe(true);
  expect(topState.missingGlyphs.ok, JSON.stringify(topState.missingGlyphs.violations)).toBe(true);
  expect(topState.topbarOverlap.ok, JSON.stringify(topState.topbarOverlap.violations)).toBe(true);
  expect(topState.platesOverlap.ok, JSON.stringify(topState.platesOverlap.violations)).toBe(true);

  // Click "Books" topic (id 103) and verify setInnerPeer receives threadId 103
  await page.locator('[data-testid="chat-topics-bar"] button[data-topic-id="103"]').click();
  const afterClick = await page.evaluate(() => window.__topicsBarE2E.peerCalls);
  expect(afterClick).toEqual([{peerId: -200003, threadId: 103}]);

  // Toggle Left rail mode and verify .has-topics-bar-left + zero overlap
  await page.evaluate(() => window.__topicsBarE2E.bar.toggleModeBtn.click());
  await page.waitForTimeout(50);

  const leftState = await page.evaluate(async() => {
    const {auditNoMissingGlyphs, auditNoSiblingOverlap} = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {bar, chatEl, topbar, floatingPlates, bubbles} = window.__topicsBarE2E;
    const barRect = bar.container.getBoundingClientRect();
    const platesStyle = getComputedStyle(floatingPlates);
    const bubblesStyle = getComputedStyle(bubbles);
    return {
      hasLeftClass: chatEl.classList.contains('has-topics-bar-left'),
      hasTopClass: chatEl.classList.contains('has-topics-bar-top'),
      missingGlyphs: auditNoMissingGlyphs(chatEl),
      topbarOverlap: auditNoSiblingOverlap([topbar, bar.container], 1),
      barWidth: barRect.width,
      platesPaddingLeft: parseFloat(platesStyle.paddingLeft),
      bubblesPaddingLeft: parseFloat(bubblesStyle.paddingLeft)
    };
  });

  expect(leftState.hasLeftClass).toBe(true);
  expect(leftState.hasTopClass).toBe(false);
  expect(leftState.missingGlyphs.ok, JSON.stringify(leftState.missingGlyphs.violations)).toBe(true);
  expect(leftState.topbarOverlap.ok, JSON.stringify(leftState.topbarOverlap.violations)).toBe(true);
  expect(leftState.platesPaddingLeft).toBeGreaterThanOrEqual(leftState.barWidth - 1);
  expect(leftState.bubblesPaddingLeft).toBeGreaterThanOrEqual(leftState.barWidth - 1);
  expect(runtimeErrors).toEqual([]);
});

test('3. unified search filters & input placeholder alignment hold at 100%, 125%, and 150% zoom', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  await page.evaluate(async() => {
    const {default: InputSearch} = await import('/src/components/inputSearch.js');
    const {
      createSearchFilterToggleButton,
      createSearchFiltersPanel,
      createSearchChipsStrip,
      createSearchFilterChip
    } = await import('/src/components/search/searchFiltersPanel.js');

    const sidebar = document.createElement('div');
    sidebar.className = 'sidebar-left';
    sidebar.style.cssText = 'width:360px;background:var(--surface-color);padding:12px;box-sizing:border-box;';

    const header = document.createElement('div');
    header.className = 'sidebar-header';
    header.style.cssText = 'display:flex;align-items:center;gap:8px;position:relative;padding:0;';

    const inputSearch = new InputSearch({placeholder: 'Search', noPlaceholderAnimation: true});
    inputSearch.container.style.flex = '1 1 auto';

    const state = {
      open: false,
      activeMedia: 'inputMessagesFilterEmpty',
      activeMediaLabel: '',
      activeScope: 'all',
      datePreset: 'any',
      dateLabel: ''
    };

    const chipsStrip = createSearchChipsStrip();

    const renderChips = () => {
      const chips = [];
      if(state.activeMedia !== 'inputMessagesFilterEmpty') {
        chips.push(createSearchFilterChip({
          labelNode: state.activeMediaLabel,
          onRemove: () => {
            state.activeMedia = 'inputMessagesFilterEmpty';
            state.activeMediaLabel = '';
            syncAll();
          }
        }));
      }
      if(state.datePreset !== 'any') {
        chips.push(createSearchFilterChip({
          labelNode: state.dateLabel,
          onRemove: () => {
            state.datePreset = 'any';
            state.dateLabel = '';
            syncAll();
          }
        }));
      }
      chipsStrip.setChips(chips);
    };

    const toggle = createSearchFilterToggleButton({
      onToggle: () => {
        state.open = !state.open;
        syncAll();
      }
    });

    const panel = createSearchFiltersPanel({
      showMediaFilters: true,
      showChatScope: true,
      showDateFilters: true,
      onMediaChange: (item) => {
        state.activeMedia = item.id;
        state.activeMediaLabel = item.label;
        syncAll();
      },
      onChatScopeChange: (scopeId) => {
        state.activeScope = scopeId;
        syncAll();
      },
      onDateChange: ({preset}) => {
        state.datePreset = preset;
        state.dateLabel = preset === 'week' ? '7 days' : preset === 'today' ? 'Today' : preset === 'month' ? '30 days' : '';
        syncAll();
      },
      onReset: () => {
        state.activeMedia = 'inputMessagesFilterEmpty';
        state.activeMediaLabel = '';
        state.activeScope = 'all';
        state.datePreset = 'any';
        state.dateLabel = '';
        syncAll();
      }
    });

    const syncAll = () => {
      const hasActive = state.activeMedia !== 'inputMessagesFilterEmpty' || state.activeScope !== 'all' || state.datePreset !== 'any';
      toggle.setState({open: state.open, active: hasActive});
      panel.setOpen(state.open);
      panel.sync({
        activeMedia: state.activeMedia,
        activeScope: state.activeScope,
        datePreset: state.datePreset,
        hasActiveFilters: hasActive
      });
      renderChips();
    };
    syncAll();

    header.append(inputSearch.container, toggle.button);
    sidebar.append(header, chipsStrip.element, panel.element);
    document.getElementById('e2e-root').append(sidebar);
    window.__searchE2E = {sidebar, inputSearch, toggle, panel, chipsStrip};
  });

  // Check placeholder alignment at 100%, 125%, 150% zoom
  const alignmentResults = await page.evaluate(async() => {
    const {auditInputPlaceholderAlignment} = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {applyInterfaceScale} = await import('/src/helpers/interfaceAppearance.js');
    const {inputSearch} = window.__searchE2E;
    const out = [];
    for(const scale of [100, 125, 150]) {
      applyInterfaceScale({defaultInterfaceScale: scale === 100, interfaceScale: scale});
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      out.push({scale, ...auditInputPlaceholderAlignment(inputSearch.container, 4)});
    }
    applyInterfaceScale({defaultInterfaceScale: true, interfaceScale: 100});
    return out;
  });

  for(const res of alignmentResults) {
    expect(res.ok, `scale ${res.scale}% placeholder alignment: ${JSON.stringify(res)}`).toBe(true);
    expect(res.iconOverlapPx, `scale ${res.scale}% icon overlap`).toBe(0);
  }

  // Click Filters toggle, select Files + 7 days
  await page.locator('button[aria-label="Search filters"]').click();
  await page.getByRole('button', {name: 'Files', exact: true}).click();
  await page.getByRole('button', {name: '7 days', exact: true}).click();

  const chips = page.locator('.ds-pill--removable');
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toContainText('Files');
  await expect(chips.nth(1)).toContainText('7 days');

  const chipAudit = await page.evaluate(async() => {
    const {auditNoSiblingOverlap, auditNoHorizontalOverflow} = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {sidebar, chipsStrip} = window.__searchE2E;
    const chipEls = Array.from(chipsStrip.element.querySelectorAll('.ds-pill--removable'));
    const paddings = chipEls.map((el) => {
      const s = getComputedStyle(el);
      return {left: parseFloat(s.paddingLeft), right: parseFloat(s.paddingRight), gap: parseFloat(s.columnGap || s.gap || '0')};
    });
    return {
      overlap: auditNoSiblingOverlap(chipEls, 1),
      overflow: auditNoHorizontalOverflow(sidebar, 1),
      paddings
    };
  });

  expect(chipAudit.overlap.ok, JSON.stringify(chipAudit.overlap.violations)).toBe(true);
  expect(chipAudit.overflow.ok, JSON.stringify(chipAudit.overflow.violations)).toBe(true);
  for(const pad of chipAudit.paddings) {
    expect(pad.left).toBeGreaterThan(0);
    expect(pad.right).toBeGreaterThan(0);
  }

  // Remove first chip via × button
  await chips.nth(0).locator('.ds-pill__remove').click();
  await expect(chips).toHaveCount(1);
  await expect(chips.nth(0)).toContainText('7 days');

  // Click Reset filters
  await page.getByRole('button', {name: 'Reset filters'}).click();
  await expect(chips).toHaveCount(0);

  const postResetOverflow = await page.evaluate(async() => {
    const {auditNoHorizontalOverflow} = await import('/src/tests/fixtures/anonymizedApi/index.js');
    return auditNoHorizontalOverflow(window.__searchE2E.sidebar, 1);
  });
  expect(postResetOverflow.ok, JSON.stringify(postResetOverflow.violations)).toBe(true);
  expect(runtimeErrors).toEqual([]);
});

test('4. profile header avatar spacing & initials scaling (PeerProfileAvatar.vue)', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  const result = await page.evaluate(async() => {
    const {createApp, h, vaporInteropPlugin} = window.__vue;
    const {default: PeerProfileAvatar} = await import('/src/components/profile/PeerProfileAvatar.vue');
    const {
      auditAvatarTitleSpacing,
      auditNoHorizontalOverflow
    } = await import('/src/tests/fixtures/anonymizedApi/index.js');

    const host = document.createElement('div');
    host.className = 'profile-content-native';
    host.style.cssText = 'width:400px;background:var(--background-color);padding:0 12px 20px;box-sizing:border-box;';
    document.getElementById('e2e-root').append(host);

    const makeMockControllerFactory = ({initials, label, color}) => () => ({
      getSnapshot: () => ({
        label,
        color,
        initials,
        icon: '',
        hasPhoto: false,
        imageUrl: '',
        videoUrl: '',
        videoStartTs: 0,
        imageError: false
      }),
      subscribe: () => () => {},
      refresh: async() => {},
      update: async() => {},
      imageFailed: () => {},
      dispose: () => {}
    });

    const app = createApp({
      render() {
        return h('header', {
          class: 'profile-header',
          style: 'display:grid;justify-items:center;gap:var(--ds-space-3-5);padding:var(--ds-space-6) var(--ds-space-4) var(--ds-space-5);'
        }, [
          h('div', {class: 'profile-avatar-button', style: 'width:136px;height:136px;border-radius:50%;overflow:hidden;'}, [
            h(PeerProfileAvatar, {
              controllerFactory: makeMockControllerFactory({initials: 'AM', label: 'Alex Mercer', color: 3}),
              middleware: () => true,
              peerId: 100001,
              size: 136
            })
          ]),
          h('div', {
            class: 'profile-identity',
            style: 'display:grid;justify-items:center;gap:var(--ds-space-1);text-align:center;'
          }, [
            h('h1', {class: 'profile-name', style: 'margin:0;font-size:var(--ds-text-2xl);font-weight:700;'}, 'Alex Mercer'),
            h('p', {class: 'profile-subtitle', style: 'margin:0;font-size:var(--ds-text-md);color:var(--secondary-text-color);'}, 'online')
          ]),
          h('div', {
            class: 'profile-header-actions',
            style: 'display:grid;grid-auto-flow:column;gap:var(--ds-space-2);width:100%;'
          }, [
            h('button', {type: 'button', class: 'btn-primary'}, 'Message'),
            h('button', {type: 'button', class: 'btn-primary'}, 'Mute')
          ])
        ]);
      }
    });

    app.use(vaporInteropPlugin);
    app.mount(host);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const avatarEl = host.querySelector('.profile-avatar');
    const titleEl = host.querySelector('.profile-name');
    const abbrEl = host.querySelector('.avatar-abbreviation');
    const spacing = auditAvatarTitleSpacing(avatarEl, titleEl, 10);
    const overflow = auditNoHorizontalOverflow(host, 1);
    const abbrFontSize = parseFloat(getComputedStyle(abbrEl).fontSize);
    const avatarRect = avatarEl.getBoundingClientRect();

    app.unmount();
    return {
      initialsText: abbrEl.textContent.trim(),
      abbrFontSize,
      avatarWidth: avatarRect.width,
      avatarHeight: avatarRect.height,
      spacing,
      overflow
    };
  });

  expect(result.initialsText).toBe('AM');
  expect(result.avatarWidth).toBeCloseTo(136, 0);
  expect(result.avatarHeight).toBeCloseTo(136, 0);
  expect(result.abbrFontSize, '136px avatar initials fontSize').toBeGreaterThanOrEqual(38);
  expect(result.spacing.ok, `avatar-title spacing: ${JSON.stringify(result.spacing)}`).toBe(true);
  expect(result.overflow.ok, `profile overflow: ${JSON.stringify(result.overflow.violations)}`).toBe(true);
  expect(runtimeErrors).toEqual([]);
});

test('5. menus (.btn-menu), empty badges (.is-badge-empty) & bubble timestamps alignment', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  const result = await page.evaluate(async() => {
    const {
      auditReadableFontSizes,
      auditNoVisibleEmptyBadges,
      auditInlineIconVerticalAlignment
    } = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {default: Icon} = await import('/src/components/icon.js');

    const root = document.getElementById('e2e-root');
    const stage = document.createElement('div');
    stage.style.cssText = 'position:relative;padding:24px;display:flex;flex-direction:column;gap:24px;width:480px;';

    // 1. Real .btn-menu (SendAs / context menu)
    const menu = document.createElement('div');
    menu.className = 'btn-menu active was-open';
    menu.style.cssText = 'position:relative;display:flex;flex-direction:column;opacity:1;transform:none;';
    for(const text of ['Send as Alex Mercer', 'Send as Engineering Guild', 'Schedule Message']) {
      const item = document.createElement('div');
      item.className = 'btn-menu-item';
      const label = document.createElement('span');
      label.className = 'btn-menu-item-text';
      label.textContent = text;
      item.append(Icon('user', 'btn-menu-item-icon'), label);
      menu.append(item);
    }

    // 2. Empty badge that MUST remain display:none
    const emptyBadge = document.createElement('span');
    emptyBadge.className = 'badge identity-circle badge-24 is-badge-empty';

    // 2b. Real chatlist row title for title font size audit
    const titleRow = document.createElement('div');
    titleRow.className = 'chatlist';
    const chatRow = document.createElement('div');
    chatRow.className = 'row no-wrap row-with-padding chatlist-chat';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'row-title dialog-title';
    const rowTitle = document.createElement('span');
    rowTitle.className = 'user-title';
    rowTitle.textContent = 'Daily Signal';
    titleWrap.append(rowTitle);
    chatRow.append(titleWrap);
    titleRow.append(chatRow);

    // 3. Real .bubble .message .time (66 👁 10:34 ✏️)
    const bubble = document.createElement('div');
    bubble.className = 'bubble channel-post is-in';
    bubble.style.cssText = 'position:relative;width:320px;';
    const content = document.createElement('div');
    content.className = 'bubble-content';
    const message = document.createElement('div');
    message.className = 'message';
    message.style.cssText = 'position:relative;padding:8px 12px 10px;';
    const textSpan = document.createElement('span');
    textSpan.textContent = 'Release notes published for offline verification. ';

    const time = document.createElement('span');
    time.className = 'time';
    const timeInner = document.createElement('span');
    timeInner.className = 'time-inner';

    const viewsText = document.createElement('span');
    viewsText.className = 'time-views';
    viewsText.textContent = '66';
    const viewsIcon = Icon('eye1', 'time-icon', 'time-icon-views');

    const clockText = document.createElement('span');
    clockText.className = 'time-text';
    clockText.textContent = '10:34';
    const editedIcon = Icon('edit', 'time-icon', 'time-edited');

    timeInner.append(viewsText, viewsIcon, clockText, editedIcon);
    time.append(timeInner);
    message.append(textSpan, time);
    content.append(message);
    bubble.append(content);

    stage.append(menu, emptyBadge, titleRow, bubble);
    root.append(stage);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    return {
      menuFonts: auditReadableFontSizes(menu, ['.btn-menu-item-text'], 13),
      titleFonts: auditReadableFontSizes(stage, ['.user-title'], 13.5),
      emptyBadges: auditNoVisibleEmptyBadges(stage),
      emptyBadgeDisplay: getComputedStyle(emptyBadge).display,
      viewsAlign: auditInlineIconVerticalAlignment(viewsIcon, viewsText, 3),
      editedAlign: auditInlineIconVerticalAlignment(editedIcon, clockText, 3)
    };
  });

  expect(result.menuFonts.ok, `menu fonts: ${JSON.stringify(result.menuFonts.violations)}`).toBe(true);
  expect(result.titleFonts.ok, `title fonts: ${JSON.stringify(result.titleFonts.violations)}`).toBe(true);
  expect(result.emptyBadges.ok, `empty badges: ${JSON.stringify(result.emptyBadges.violations)}`).toBe(true);
  expect(result.emptyBadgeDisplay).toBe('none');
  expect(result.viewsAlign.ok, `views icon alignment: ${JSON.stringify(result.viewsAlign)}`).toBe(true);
  expect(result.editedAlign.ok, `edited icon alignment: ${JSON.stringify(result.editedAlign)}`).toBe(true);
  expect(runtimeErrors).toEqual([]);
});

test('6. auto document thumbnails decode real canvas WebP/JPEG images for epub, odt, docx, cbz, yml, png', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  const results = await page.evaluate(async() => {
    const {
      ANONYMIZED_DATASET,
      DOCUMENTS_BY_ID,
      createAnonymizedManagers,
      createSampleDocumentBlobs
    } = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {
      generateDocumentThumbnail,
      clearDocumentThumbnailCache
    } = await import('/src/helpers/documentThumbnails/index.js');

    clearDocumentThumbnailCache();
    const managers = createAnonymizedManagers(ANONYMIZED_DATASET);
    const blobs = createSampleDocumentBlobs();
    const docIds = ['900002', '900003', '900004', '900005', '900006', '900007'];

    const decodeImg = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight});
      img.onerror = () => reject(new Error(`Failed to decode thumbnail: ${src?.slice(0, 48)}`));
      img.src = src;
    });

    const out = [];
    for(const docId of docIds) {
      const doc = DOCUMENTS_BY_ID[docId];
      const dataUrl = await generateDocumentThumbnail({
        doc,
        managers,
        middleware: () => true,
        size: 108,
        autoDownload: true,
        _deps: {
          getCacheContext: () => ({downloaded: true}),
          fetchPayload: async() => ({blob: blobs.byDocId[docId]})
        }
      });
      const decoded = dataUrl ? await decodeImg(dataUrl) : {naturalWidth: 0, naturalHeight: 0};
      out.push({
        docId,
        fileName: doc.file_name,
        hasDataUrl: typeof dataUrl === 'string' && /^data:image\/(webp|jpeg|png);base64,/.test(dataUrl),
        prefix: typeof dataUrl === 'string' ? dataUrl.slice(0, 32) : String(dataUrl),
        ...decoded
      });
    }
    return out;
  });

  expect(results).toHaveLength(6);
  for(const item of results) {
    expect(item.hasDataUrl, `${item.fileName} dataUrl prefix: ${item.prefix}`).toBe(true);
    expect(item.naturalWidth, `${item.fileName} naturalWidth`).toBeGreaterThan(0);
    expect(item.naturalHeight, `${item.fileName} naturalHeight`).toBeGreaterThan(0);
  }
  expect(runtimeErrors).toEqual([]);
});

test('7. zoom scaling scales --messages-text-size in rem & keeps --message-lane-width wide', async({page, runtimeErrors}) => {
  await gotoHarness(page, {width: 1280, height: 800});

  const snapshots = await page.evaluate(async() => {
    const {applyInterfaceScale} = await import('/src/helpers/interfaceAppearance.js');
    const {default: updateColumnWidths, installColumnWidthsUpdater} = await import('/src/helpers/updateColumnWidths.js');

    installColumnWidthsUpdater();
    document.documentElement.style.setProperty('--messages-text-size', '0.8125rem');

    const bubble = document.createElement('div');
    bubble.className = 'bubble is-in';
    const message = document.createElement('div');
    message.className = 'message';
    message.textContent = 'Zoom scaling message sample';
    bubble.append(message);
    document.getElementById('e2e-root').append(bubble);

    const out = [];
    for(const scale of [100, 125, 150]) {
      applyInterfaceScale({defaultInterfaceScale: scale === 100, interfaceScale: scale});
      updateColumnWidths();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const msgFontPx = parseFloat(getComputedStyle(message).fontSize);
      const laneRaw = getComputedStyle(document.documentElement).getPropertyValue('--message-lane-width').trim();
      const lanePx = parseFloat(laneRaw);
      out.push({scale, msgFontPx, laneRaw, lanePx});
    }
    applyInterfaceScale({defaultInterfaceScale: true, interfaceScale: 100});
    updateColumnWidths();
    return out;
  });

  expect(snapshots[0].msgFontPx).toBeCloseTo(13, 1);
  expect(snapshots[1].msgFontPx).toBeCloseTo(16.25, 1);
  expect(snapshots[2].msgFontPx).toBeCloseTo(19.5, 1);
  for(const snap of snapshots) {
    expect(snap.lanePx, `scale ${snap.scale}% --message-lane-width=${snap.laneRaw}`).toBeGreaterThan(400);
  }
  expect(runtimeErrors).toEqual([]);
});

test('8. day & night theme switch keeps zero overflow, zero missing glyphs, zero empty badges, and zero console errors', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  const results = await page.evaluate(async() => {
    const {
      auditNoHorizontalOverflow,
      auditNoMissingGlyphs,
      auditNoVisibleEmptyBadges
    } = await import('/src/tests/fixtures/anonymizedApi/index.js');
    const {default: Icon} = await import('/src/components/icon.js');

    const root = document.getElementById('e2e-root');
    const shell = document.createElement('div');
    shell.style.cssText = 'width:100%;max-width:960px;padding:16px;box-sizing:border-box;background:var(--background-color);color:var(--primary-text-color);display:flex;flex-direction:column;gap:12px;';

    const card = document.createElement('div');
    card.style.cssText = 'background:var(--surface-color);padding:12px 16px;border-radius:var(--ds-radius-lg);display:flex;align-items:center;justify-content:space-between;';
    const title = document.createElement('span');
    title.className = 'user-title';
    title.textContent = 'Knowledge Base';
    const populatedBadge = document.createElement('span');
    populatedBadge.className = 'badge badge-20 badge-primary';
    populatedBadge.textContent = '12';
    const emptyBadge = document.createElement('span');
    emptyBadge.className = 'badge identity-circle badge-24 is-badge-empty';
    card.append(Icon('topics'), title, populatedBadge, emptyBadge);
    shell.append(card);
    root.append(shell);

    const checkTheme = async(night) => {
      document.body.classList.toggle('night', night);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return {
        theme: night ? 'night' : 'day',
        bg: getComputedStyle(document.body).getPropertyValue('--input-search-background-color').trim(),
        overflow: auditNoHorizontalOverflow(shell, 1),
        missingGlyphs: auditNoMissingGlyphs(shell),
        emptyBadges: auditNoVisibleEmptyBadges(shell)
      };
    };

    const nightSnap = await checkTheme(true);
    const daySnap = await checkTheme(false);
    const backToNight = await checkTheme(true);
    return {nightSnap, daySnap, backToNight};
  });

  for(const snap of [results.nightSnap, results.daySnap, results.backToNight]) {
    expect(snap.overflow.ok, `${snap.theme} overflow: ${JSON.stringify(snap.overflow.violations)}`).toBe(true);
    expect(snap.missingGlyphs.ok, `${snap.theme} missing glyphs: ${JSON.stringify(snap.missingGlyphs.violations)}`).toBe(true);
    expect(snap.emptyBadges.ok, `${snap.theme} empty badges: ${JSON.stringify(snap.emptyBadges.violations)}`).toBe(true);
  }
  expect(results.nightSnap.bg).not.toBe(results.daySnap.bg);
  expect(runtimeErrors).toEqual([]);
});

test('9. PrivateCallPopup avatar sizing, centered info & non-overlapping bottom controls', async({page, runtimeErrors}) => {
  await gotoHarness(page);

  const result = await page.evaluate(async() => {
    await import('/src/helpers/peerIdPolyfill.js');
    const {mountVueRegion} = await import('/src/vue/index.js');
    const {default: PrivateCallPopup} = await import('/src/vue/call/PrivateCallPopup.vue');
    await import('/src/components/call/call.scss');
    const {auditNoSiblingOverlap, auditNoHorizontalOverflow} = await import('/src/tests/fixtures/anonymizedApi/uiAuditors.js');
    const {getMiddleware} = await import('/src/helpers/middleware.js');
    const EventListenerBase = (await import('/src/helpers/eventListenerBase.js')).default;

    const root = document.getElementById('e2e-root');
    const popupShell = document.createElement('div');
    popupShell.className = 'popup popup-call night active';
    popupShell.style.cssText = 'position:relative;width:400px;height:580px;overflow:hidden;border-radius:12px;background:#182018;';
    root.append(popupShell);

    const mockInstance = Object.assign(new EventListenerBase(), {
      interlocutorUserId: 100002,
      connectionState: 3,
      isOutgoing: true,
      isMuted: false,
      isSharingVideo: false,
      isSharingScreen: false,
      duration: 42,
      getMediaState: (type) => type === 'output' ? {muted: true, videoState: 'inactive', screencastState: 'inactive'} : {muted: false, videoState: 'inactive', screencastState: 'inactive'},
      getEmojisFingerprint: async() => ['🦊', '🌿', '⚡', '🎯'],
      getVideoElement: () => null,
      toggleMuted: () => {},
      toggleVideoSharing: () => {},
      toggleScreenSharing: () => {},
      hangUp: () => {},
      acceptCall: () => {}
    });

    const middlewareHelper = getMiddleware();
    const handle = mountVueRegion({
      component: PrivateCallPopup,
      props: {
        instance: mockInstance,
        middleware: middlewareHelper.get(),
        onClose: () => {},
        onOpenSettings: () => {}
      },
      target: popupShell
    });

    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const shellRect = popupShell.getBoundingClientRect();
    const avatar = popupShell.querySelector('.call-avatar');
    const avatarRect = avatar.getBoundingClientRect();
    const infoRect = popupShell.querySelector('.call-info').getBoundingClientRect();
    const buttons = Array.from(popupShell.querySelectorAll('.call-controls-dock .call-button-container'));
    const buttonRects = buttons.map((b) => {
      const r = b.getBoundingClientRect();
      return {
        left: Math.round(r.left - shellRect.left),
        right: Math.round(r.right - shellRect.left),
        width: Math.round(r.width)
      };
    });
    const outOfBounds = buttonRects.filter((r) => r.left < 0 || r.right > shellRect.width + 1);
    const overlap = auditNoSiblingOverlap(buttons, 1);
    const overflow = auditNoHorizontalOverflow(popupShell, 1);

    handle.unmount();
    middlewareHelper.destroy();

    return {
      avatarWidth: Math.round(avatarRect.width),
      avatarHeight: Math.round(avatarRect.height),
      infoTopRelative: Math.round(infoRect.top - shellRect.top),
      buttonCount: buttons.length,
      buttonRects,
      outOfBounds,
      overlap,
      overflow
    };
  });

  expect(result.avatarWidth).toBeGreaterThanOrEqual(128);
  expect(result.avatarHeight).toBeGreaterThanOrEqual(128);
  expect(result.infoTopRelative).toBeGreaterThan(120);
  expect(result.buttonCount).toBeGreaterThanOrEqual(3);
  expect(result.outOfBounds).toEqual([]);
  expect(result.overlap.ok, JSON.stringify(result.overlap.violations)).toBe(true);
  expect(result.overflow.ok, JSON.stringify(result.overflow.violations)).toBe(true);
  expect(runtimeErrors).toEqual([]);
});
