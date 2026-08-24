import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {getCurrentVersion, watchLangFileWithInterval} = require('../../watch-lang.js');

const waitFor = async(predicate) => {
  const timeoutAt = Date.now() + 1000;

  while(Date.now() < timeoutAt) {
    if(predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }

  throw new Error('Timed out waiting for language watcher');
};

describe('language output watcher', () => {
  let directory;

  afterEach(() => {
    rmSync(directory, {recursive: true, force: true});
  });

  test('synchronizes clean starts and increments only after a source change', async() => {
    directory = mkdtempSync(join(tmpdir(), 'ugram-lang-watcher-'));
    const langFilePath = join(directory, 'lang.js');
    const langSignFilePath = join(directory, 'langSign.js');
    const versionFilePath = join(directory, 'langPackLocalVersion.js');
    const generatedFilePath = join(directory, 'langPack.strings');
    const generatedSnapshots = [];
    const generate = () => {
      const snapshot = [langFilePath, langSignFilePath]
      .map(filePath => readFileSync(filePath, 'utf8'))
      .join('\n');
      generatedSnapshots.push(snapshot);
      writeFileSync(generatedFilePath, snapshot);
    };
    const watcherOptions = {
      langFilePath,
      langSignFilePath,
      versionFilePath,
      generate,
      intervalMs: 5
    };

    writeFileSync(langFilePath, 'first');
    writeFileSync(langSignFilePath, 'signed');
    writeFileSync(versionFilePath, 'const langPackLocalVersion = 41;export default langPackLocalVersion;\n');

    watchLangFileWithInterval(watcherOptions).close();
    watchLangFileWithInterval(watcherOptions).close();

    expect(getCurrentVersion(versionFilePath)).toBe(41);
    expect(generatedSnapshots).toEqual(['first\nsigned', 'first\nsigned']);

    const watcher = watchLangFileWithInterval(watcherOptions);
    writeFileSync(langFilePath, 'second');
    await waitFor(() => getCurrentVersion(versionFilePath) === 42);
    watcher.close();

    expect(readFileSync(generatedFilePath, 'utf8')).toBe('second\nsigned');
    expect(generatedSnapshots).toEqual(['first\nsigned', 'first\nsigned', 'first\nsigned', 'second\nsigned']);
  });
});
