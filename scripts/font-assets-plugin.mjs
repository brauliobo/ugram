import {cpSync} from 'node:fs';
import path from 'node:path';

export default function fontAssetsPlugin() {
  let fontSourceDir;
  let fontOutputDir;
  let shouldWrite;

  return {
    name:  'font-assets',
    apply: 'build',
    configResolved(config) {
      shouldWrite = config.build.write !== false;

      if(!shouldWrite) {
        return;
      }

      fontSourceDir = path.join(config.publicDir, 'assets', 'fonts');
      fontOutputDir = path.resolve(config.root, config.build.outDir, 'assets', 'fonts');
    },
    closeBundle() {
      if(!shouldWrite) {
        return;
      }

      cpSync(fontSourceDir, fontOutputDir, {recursive: true});
    }
  };
}
