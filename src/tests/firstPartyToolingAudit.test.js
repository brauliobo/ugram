import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = process.cwd();
const read = (file) => readFileSync(resolve(root, file), 'utf8');

describe('first-party JavaScript tooling', () => {
    it('targets runtime JavaScript language and emoji sources', () => {
        const languageUpdater = read('src/scripts/apply_new_lang.js');
        const emojiGenerator = read('src/scripts/generate_emoji_skin_tones.js');

        expect(languageUpdater).toContain('`../${part}.js`');
        expect(languageUpdater).not.toContain('`../${part}.ts`');
        expect(emojiGenerator).toContain("../config/emojiSkinTone.js");
        expect(emojiGenerator).not.toContain('{[emoji: string]: string}');
    });

    it('keeps generated emoji output in sync with the JavaScript module', () => {
        execFileSync(process.execPath, ['src/scripts/generate_emoji_skin_tones.js', '--check'], {cwd: root});
        expect(read('src/config/emojiSkinTone.js')).toContain('const EmojiSkinToneTemplates = {');
    });

    it('refreshes the runtime schema without restoring declaration tooling', () => {
        const schemaUpdater = read('schema.js');
        const packageJson = JSON.parse(read('package.json'));

        expect(schemaUpdater).toContain('src/lib/mtproto/schema.js');
        expect(schemaUpdater).not.toContain('schema.ts');
        expect(schemaUpdater).not.toContain('generate-mtproto-types');
        expect(packageJson.scripts['generate-mtproto-types']).toBeUndefined();
        expect(existsSync(resolve(root, 'src/scripts/generate_mtproto_types.js'))).toBe(false);
    });
});
