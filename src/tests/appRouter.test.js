import {afterEach, describe, expect, it} from 'vitest';
import {
  buildAppRoutePath,
  buildAppUrl,
  buildChatRouteFromPeer,
  detectAppBasePath,
  ensureDocumentBaseElement,
  getAppBasePath,
  parseAppRoute,
  resetAppBasePathCache,
  routeFromSidebarTab
} from '@helpers/appRouter';

describe('Rails-style appRouter & arbitrary base-path support', () => {
  afterEach(() => {
    delete window.__ugramBasePath;
    resetAppBasePathCache();
    document.querySelectorAll('base').forEach((el) => el.remove());
  });

  it('detects base path cleanly across /, /ugram, /ugram/, /ugram/index.html, and deep Rails routes', () => {
    expect(detectAppBasePath('/')).toBe('/');
    expect(detectAppBasePath('/index.html')).toBe('/');
    expect(detectAppBasePath('/ugram')).toBe('/ugram/');
    expect(detectAppBasePath('/ugram/')).toBe('/ugram/');
    expect(detectAppBasePath('/ugram/index.html')).toBe('/ugram/');
    expect(detectAppBasePath('/ugram/chats/@durov')).toBe('/ugram/');
    expect(detectAppBasePath('/ugram/chats/-1361193770/messages/42')).toBe('/ugram/');
    expect(detectAppBasePath('/ugram/settings/privacy')).toBe('/ugram/');
    expect(detectAppBasePath('/my/nested/app/profiles/91118049/edit')).toBe('/my/nested/app/');
    expect(detectAppBasePath('/chats/@durov')).toBe('/');
  });

  it('builds Rails-style URLs under any basePath while preserving query params', () => {
    expect(buildAppUrl({resource: 'home'}, {basePath: '/ugram/', search: '?account=2'})).toBe('/ugram/?account=2');
    expect(buildAppUrl({resource: 'chats', id: '@durov'}, {basePath: '/ugram/', search: ''})).toBe('/ugram/chats/@durov');
    expect(buildAppUrl({resource: 'chats', id: '-1001', threadId: 7, messageId: 99}, {basePath: '/', search: '?ugramEmbedded=1'}))
      .toBe('/chats/-1001/topics/7/messages/99?ugramEmbedded=1');
    expect(buildAppUrl({resource: 'profiles', id: '42'}, {basePath: '/ugram/'})).toBe('/ugram/profiles/42');
    expect(buildAppUrl({resource: 'profiles', id: '42', action: 'edit'}, {basePath: '/ugram/'})).toBe('/ugram/profiles/42/edit');
    expect(buildAppUrl({resource: 'settings'}, {basePath: '/ugram/'})).toBe('/ugram/settings');
    expect(buildAppUrl({resource: 'settings', section: 'privacy'}, {basePath: '/ugram/'})).toBe('/ugram/settings/privacy');
    expect(buildAppUrl({resource: 'archived'}, {basePath: '/ugram/'})).toBe('/ugram/archived');
    expect(buildAppUrl({resource: 'contacts'}, {basePath: '/'})).toBe('/contacts');
    expect(buildAppUrl({resource: 'auth', step: 'qr'}, {basePath: '/ugram/'})).toBe('/ugram/auth/qr');
  });

  it('parses all Rails-style routes under / and /ugram/ plus legacy hash links', () => {
    expect(parseAppRoute('/ugram/', {basePath: '/ugram/', hash: ''})).toEqual({resource: 'home', action: 'index'});
    expect(parseAppRoute('/ugram/chats/@durov', {basePath: '/ugram/', hash: ''})).toEqual({
      resource: 'chats',
      action: 'show',
      id: '@durov'
    });
    expect(parseAppRoute('/ugram/chats/-1001/messages/55', {basePath: '/ugram/', hash: ''})).toEqual({
      resource: 'chats',
      action: 'message',
      id: '-1001',
      messageId: 55
    });
    expect(parseAppRoute('/ugram/chats/-1001/topics/12/messages/88', {basePath: '/ugram/', hash: ''})).toEqual({
      resource: 'chats',
      action: 'message',
      id: '-1001',
      threadId: 12,
      messageId: 88
    });
    expect(parseAppRoute('/ugram/profiles/99/edit', {basePath: '/ugram/', hash: ''})).toEqual({
      resource: 'profiles',
      action: 'edit',
      id: '99'
    });
    expect(parseAppRoute('/ugram/settings/notifications', {basePath: '/ugram/', hash: ''})).toEqual({
      resource: 'settings',
      action: 'show',
      section: 'notifications'
    });
    expect(parseAppRoute('/archived', {basePath: '/', hash: ''})).toEqual({resource: 'archived', action: 'index'});
    // Legacy hash backwards compatibility
    expect(parseAppRoute('/ugram/', {basePath: '/ugram/', hash: '#@durov?post=12'})).toEqual({
      resource: 'chats',
      action: 'message',
      id: '@durov',
      messageId: 12,
      legacyPost: true
    });
  });

  it('maps sidebar tab instances and peers to canonical Rails routes', () => {
    class AppSettingsTab {}
    class AppArchivedTab {}
    class AppPrivacyAndSecurityTab {}
    expect(routeFromSidebarTab(new AppSettingsTab())).toEqual({resource: 'settings'});
    expect(routeFromSidebarTab(new AppArchivedTab())).toEqual({resource: 'archived'});
    expect(routeFromSidebarTab(new AppPrivacyAndSecurityTab())).toEqual({resource: 'settings', section: 'privacy'});
    expect(buildAppRoutePath(buildChatRouteFromPeer({peerId: -42, username: 'ugram'}))).toBe('chats/@ugram');
    expect(buildAppRoutePath(buildChatRouteFromPeer({peerId: -42}))).toBe('chats/-42');
  });

  it('ensures a <base href> element so relative emoji/assets resolve under nested Rails routes', () => {
    window.__ugramBasePath = '/ugram/';
    expect(getAppBasePath()).toBe('/ugram/');
    const baseEl = document.querySelector('base');
    expect(baseEl).not.toBeNull();
    expect(baseEl.getAttribute('href')).toBe('/ugram/');

    ensureDocumentBaseElement('/');
    expect(document.querySelectorAll('base')).toHaveLength(1);
    expect(document.querySelector('base').getAttribute('href')).toBe('/');
  });
});
