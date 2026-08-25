import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const read = (path) => readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), path), 'utf8');

describe('dialog list compatibility boundaries', () => {
  it('keeps projection and community lists on neutral subscriptions', () => {
    for(const path of [
      './autonomousDialogList/dialogs.js',
      './autonomousDialogList/communityDialogs.js'
    ]) {
      const source = read(path);
      expect(source).not.toMatch(/solid-js|createRoot|createEffect|usePeers|useCommunityDialogs/);
    }
  });

  it('keeps folder tabs and search group factories framework neutral', () => {
    expect(read('./foldersTabs.js')).not.toMatch(/solid-js|\.jsx|defineSolidElement/);
    expect(read('./searchGroup.js')).not.toMatch(/solid-js|\.jsx|defineSolidElement/);
    expect(read('./appSelectPeers.js')).not.toMatch(/solid-js|\.jsx|defineSolidElement/);
    expect(read('./sortedDialogList.js')).not.toMatch(/solid-js|\.jsx|defineSolidElement/);
  });
});
