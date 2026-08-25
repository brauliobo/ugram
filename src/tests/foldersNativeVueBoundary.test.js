import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';

const directory = resolve(process.cwd(), 'src/components/sidebarLeft/foldersSidebarContent');
const ownedFiles = readdirSync(directory)
  .filter((file) => /\.(js|vue)$/.test(file))
  .map((file) => ({file, source: readFileSync(resolve(directory, file), 'utf8')}));

describe('native Vue folder rail source boundary', () => {
  it.each(ownedFiles)('$file does not import or render Solid UI', ({file, source}) => {
    expect(source).not.toMatch(/from ['"]solid-js(?:\/[^'"]*)?['"]/);
    expect(source).not.toMatch(/from ['"][^'"]+\.(?:jsx|tsx)['"]/);
    if(file.endsWith('.js'))
      expect(source).not.toMatch(/<[A-Z][A-Za-z0-9]*[\s/>]/);
  });

  it.each(ownedFiles)('$file avoids legacy rendered wrappers and raw APIs', ({source}) => {
    expect(source).not.toMatch(/@components\/ripple|\bripple\s*\(/);
    expect(source).not.toMatch(/\bwrap(?:SingleEmoji|RichText|FolderTitle|Sticker)\b/);
    expect(source).not.toMatch(/\bapiManager\.(?:invokeApi|invokeApiSingle|invokeApiSingleProcess)\b/);
  });

  it('mounts the rail through Vue and keeps its helpers framework-neutral', () => {
    const mount = ownedFiles.find(({file}) => file === 'index.js').source;
    const itemModel = ownedFiles.find(({file}) => file === 'folderItemModel.js').source;
    expect(mount).toContain("import {mountVueRegion, VueRegionMode} from '@/vue'");
    expect(mount).toContain('mountVueRegion({');
    expect(mount).toContain('component: FoldersSidebar');
    expect(mount).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(mount).not.toMatch(/\bmountVue\s*\(|createApp|vaporInteropPlugin/);
    expect(itemModel).not.toMatch(/from ['"](?:vue|solid-js)/);
  });
});
