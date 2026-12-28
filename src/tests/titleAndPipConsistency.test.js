import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import App, {APP_TITLE, isLocalhostTitle, sanitizeAppTitle} from '@config/app';
import lang from '@/lang';

const rootDir = process.cwd();

describe('Title and PiP branding consistency', () => {
  it('uses Ugram as the canonical app title and sanitizes localhost / legacy Telegram titles', () => {
    expect(APP_TITLE).toBe('Ugram');
    expect(App.name).toBe('Ugram');
    expect(isLocalhostTitle('localhost:18181')).toBe(true);
    expect(isLocalhostTitle('http://localhost:18181/index.html')).toBe(true);
    expect(sanitizeAppTitle('localhost:18181')).toBe('Ugram');
    expect(sanitizeAppTitle('Telegram')).toBe('Ugram');
    expect(sanitizeAppTitle('Telegram Web')).toBe('Ugram');
    expect(sanitizeAppTitle('3 notifications — Ugram')).toBe('3 notifications — Ugram');
  });

  it('uses Ugram in lang AppName and Notifications.Count strings', () => {
    expect(lang.AppName).toBe('Ugram');
    expect(lang['Notifications.Count']).toEqual({
      one_value: '%d notification — Ugram',
      other_value: '%d notifications — Ugram'
    });
  });

  it('sets Ugram in shell.html, vite handlebars context, and web manifests without localhost titles', () => {
    const shellHtml = readFileSync(path.join(rootDir, 'shell.html'), 'utf8');
    const viteConfig = readFileSync(path.join(rootDir, 'vite.config.mjs'), 'utf8');
    const manifest = JSON.parse(readFileSync(path.join(rootDir, 'public/site.webmanifest'), 'utf8'));
    const appleManifest = JSON.parse(readFileSync(path.join(rootDir, 'public/site_apple.webmanifest'), 'utf8'));

    expect(shellHtml).toContain('<title>Ugram</title>');
    expect(viteConfig).toContain("title: 'Ugram'");
    expect(manifest.name).toBe('Ugram');
    expect(manifest.short_name).toBe('Ugram');
    expect(appleManifest.name).toBe('Ugram');
    expect(appleManifest.short_name).toBe('Ugram');
  });

  it('keeps packaged dist server on http://localhost:18181 while providing frameless Ugram PiP', () => {
    const distServer = readFileSync(path.join(rootDir, 'electron/distServer.js'), 'utf8');
    const mediaPlayer = readFileSync(path.join(rootDir, 'src/lib/mediaPlayer/index.js'), 'utf8');
    const clientPip = readFileSync(path.join(rootDir, 'src/components/clientPip.js'), 'utf8');
    const playbackController = readFileSync(path.join(rootDir, 'src/components/appMediaPlaybackController.js'), 'utf8');

    expect(distServer).toContain('18181');
    expect(distServer).toContain('http://localhost:${port}');
    expect(mediaPlayer).toContain('ugram-video-pip');
    expect(mediaPlayer).toContain('openElectronVideoPip');
    expect(mediaPlayer).toContain('resolveVideoPipTitle');
    expect(mediaPlayer).toContain('doc.title = pipTitle');
    expect(clientPip).toContain('ugram-client-pip');
    expect(clientPip).toContain('sanitizeAppTitle(document.title, APP_TITLE)');
    expect(playbackController).toContain('album: APP_TITLE');
  });
});
