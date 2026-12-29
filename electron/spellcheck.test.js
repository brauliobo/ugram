// @vitest-environment node

import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const {
  buildSpellcheckContextMenuItems,
  createSpellcheckManager,
  loadSpellcheckPrefs,
  normalizeLanguages,
  SPELLCHECK_CHANNELS,
  SPELLCHECK_PREFS_FILENAME
} = require('./spellcheck');
const {buildContextMenuTemplate} = require('./multimodal/contextMenu');

function createMockSession(options = {}) {
  let enabled = options.initialEnabled ?? true;
  let languages = options.initialLanguages ? [...options.initialLanguages] : ['en-US'];
  const addedWords = [];

  const defaultSession = {
    availableSpellCheckerLanguages: options.availableLanguages ?? ['en-US', 'en-GB', 'es-ES', 'fr', 'pt-BR'],
    setSpellCheckerEnabled:         vi.fn((next) => {
      enabled = Boolean(next);
    }),
    setSpellCheckerLanguages:       vi.fn((next) => {
      languages = [...next];
    }),
    getSpellCheckerLanguages:       vi.fn(() => [...languages]),
    addWordToSpellCheckerDictionary: vi.fn((word) => {
      addedWords.push(word);
      return true;
    }),
    _getState:                      () => ({enabled, languages: [...languages], addedWords: [...addedWords]})
  };

  return {defaultSession};
}

function createMockIpcMain() {
  const handlers = new Map();
  return {
    handlers,
    ipcMain: {
      handle:        vi.fn((channel, fn) => handlers.set(channel, fn)),
      removeHandler: vi.fn((channel) => handlers.delete(channel))
    }
  };
}

describe('Electron native spellchecker (electron/spellcheck.js)', () => {
  it('initializes from defaultSession, persists preferences under userDataDir, and restores across restarts', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-spellcheck-'));
    const prefsPath = path.join(dir, SPELLCHECK_PREFS_FILENAME);
    const session = createMockSession();
    const {handlers, ipcMain} = createMockIpcMain();

    const manager = createSpellcheckManager({session, ipcMain, prefsPath});

    expect(manager.prefsPath).toBe(prefsPath);
    expect(manager.isEnabled()).toBe(true);
    expect(manager.getAvailableLanguages()).toEqual(['en-US', 'en-GB', 'es-ES', 'fr', 'pt-BR']);
    expect(manager.getLanguages()).toEqual(['en-US']);
    expect(session.defaultSession.setSpellCheckerEnabled).toHaveBeenCalledWith(true);

    // Update languages (normalizing case, deduplicating, and dropping unsupported locales)
    const updated = manager.setLanguages(['pt-br', 'EN-US', 'pt-BR', 'xx-INVALID', '']);
    expect(updated.languages).toEqual(['pt-BR', 'en-US']);
    expect(session.defaultSession.setSpellCheckerLanguages).toHaveBeenLastCalledWith(['pt-BR', 'en-US']);

    // Disable spellchecker and verify persistence
    const disabled = manager.setEnabled(false);
    expect(disabled.enabled).toBe(false);
    expect(session.defaultSession.setSpellCheckerEnabled).toHaveBeenLastCalledWith(false);

    const onDisk = JSON.parse(await readFile(prefsPath, 'utf8'));
    expect(onDisk).toEqual({
      enabled:   false,
      languages: ['pt-BR', 'en-US']
    });

    // Add custom dictionary word
    expect(manager.addWordToSpellCheckerDictionary('  Ugramify  ')).toBe(true);
    expect(session.defaultSession.addWordToSpellCheckerDictionary).toHaveBeenCalledWith('Ugramify');
    expect(manager.addWordToSpellCheckerDictionary('   ')).toBe(false);

    // Verify IPC handlers round-trip cleanly
    expect(handlers.get(SPELLCHECK_CHANNELS.getAvailableLanguages)()).toEqual(['en-US', 'en-GB', 'es-ES', 'fr', 'pt-BR']);
    expect(handlers.get(SPELLCHECK_CHANNELS.setEnabled)({}, true).enabled).toBe(true);
    expect(handlers.get(SPELLCHECK_CHANNELS.setLanguages)({}, ['es-ES']).languages).toEqual(['es-ES']);
    expect(handlers.get(SPELLCHECK_CHANNELS.getLanguages)()).toEqual(['es-ES']);
    expect(handlers.get(SPELLCHECK_CHANNELS.addWord)({}, 'VaporJS')).toBe(true);
    expect(handlers.get(SPELLCHECK_CHANNELS.getState)()).toEqual({
      enabled:            true,
      languages:          ['es-ES'],
      availableLanguages: ['en-US', 'en-GB', 'es-ES', 'fr', 'pt-BR']
    });

    manager.destroy();
    expect(handlers.size).toBe(0);

    // New manager instance restores persisted settings and applies them to session.defaultSession
    const secondSession = createMockSession({initialLanguages: ['fr']});
    const restored = createSpellcheckManager({session: secondSession, userDataDir: dir});
    expect(restored.isEnabled()).toBe(true);
    expect(restored.getLanguages()).toEqual(['es-ES']);
    expect(secondSession.defaultSession.setSpellCheckerEnabled).toHaveBeenCalledWith(true);
    expect(secondSession.defaultSession.setSpellCheckerLanguages).toHaveBeenCalledWith(['es-ES']);

    // Extra attached partition sessions receive current settings too
    const partitionSession = {
      setSpellCheckerEnabled:          vi.fn(),
      setSpellCheckerLanguages:        vi.fn(),
      addWordToSpellCheckerDictionary: vi.fn(() => true)
    };
    restored.attachSession(partitionSession);
    expect(partitionSession.setSpellCheckerEnabled).toHaveBeenCalledWith(true);
    expect(partitionSession.setSpellCheckerLanguages).toHaveBeenCalledWith(['es-ES']);
    restored.addWord('MultiPartitionWord');
    expect(partitionSession.addWordToSpellCheckerDictionary).toHaveBeenCalledWith('MultiPartitionWord');
    restored.destroy();
  });

  it('falls back safely on malformed preferences JSON and normalizes language lists', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-spellcheck-corrupt-'));
    const prefsPath = path.join(dir, SPELLCHECK_PREFS_FILENAME);
    await writeFile(prefsPath, '{not valid json', 'utf8');

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(loadSpellcheckPrefs(prefsPath)).toEqual({enabled: true, languages: []});
    } finally {
      warnSpy.mockRestore();
    }

    expect(normalizeLanguages([' en-US ', 'en-us', null, 42, 'pt-BR'])).toEqual(['en-US', 'pt-BR']);
  });

  it('builds native context menu items for misspelled words and integrates with multimodal contextMenu', () => {
    const replaceMisspelling = vi.fn();
    const addWordToSpellCheckerDictionary = vi.fn();
    const webContents = {
      replaceMisspelling,
      session: {addWordToSpellCheckerDictionary},
      getURL:  () => 'https://web.whatsapp.com/',
      getTitle: () => 'WhatsApp'
    };

    // Empty when there is no misspelled word
    expect(buildSpellcheckContextMenuItems(webContents, {misspelledWord: ''})).toEqual([]);
    expect(buildSpellcheckContextMenuItems(webContents, {})).toEqual([]);

    // Misspelled word with suggestions
    const items = buildSpellcheckContextMenuItems(webContents, {
      misspelledWord:        'helo',
      dictionarySuggestions: ['hello', 'halo', '']
    });

    expect(items.map((item) => item.label || item.type)).toEqual([
      'hello',
      'halo',
      'Add "helo" to Dictionary',
      'separator'
    ]);

    items[0].click();
    expect(replaceMisspelling).toHaveBeenCalledWith('hello');

    items[2].click();
    expect(addWordToSpellCheckerDictionary).toHaveBeenCalledWith('helo');

    // Integrated into multimodal contextMenu ahead of edit items
    const template = buildContextMenuTemplate({
      mode:       'whatsapp',
      webContents,
      params:     {
        isEditable:            true,
        misspelledWord:        'telegrm',
        dictionarySuggestions: ['telegram'],
        editFlags:             {canCut: true, canCopy: true, canPaste: true}
      }
    });

    const summary = template.map((item) => item.label || item.type);
    expect(summary.slice(0, 7)).toEqual([
      'telegram',
      'Add "telegrm" to Dictionary',
      'separator',
      'Cut',
      'Copy',
      'Paste',
      'Select All'
    ]);
    expect(summary).toContain('Share to Telegram');

    template[0].click();
    expect(replaceMisspelling).toHaveBeenCalledWith('telegram');
    template[1].click();
    expect(addWordToSpellCheckerDictionary).toHaveBeenCalledWith('telegrm');

    // Non-editable misspelled target does not produce consecutive duplicate separators
    const nonEditableTemplate = buildContextMenuTemplate({
      mode:       'x',
      webContents,
      params:     {
        isEditable:            false,
        misspelledWord:        'typpo',
        dictionarySuggestions: []
      }
    });
    const nonEditableSummary = nonEditableTemplate.map((item) => item.label || item.type);
    expect(nonEditableSummary.slice(0, 3)).toEqual([
      'Add "typpo" to Dictionary',
      'separator',
      'Share to Telegram'
    ]);
  });
});
