import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {extractApiCallSites, parseSchema, ROOT} from '../../api-registry/extractor.mjs';
import {loadManagers} from '../../api-registry/managers.mjs';

const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));

export function describeProvider(parser) {
  const {layer, methods} = parseSchema(readJson('src/scripts/out/schema.json'));
  return {
    title: `Telegram API layer ${layer}`,
    methods: [...methods.values()].map(({method, namespace}) => ({name: method, group: namespace})),
    excluded: new Map(readJson('scripts/api-registry-exclusions.json').map(({method, reason}) => [method, reason])),
    receivers: new Map([...loadManagers(parser).managers].map(([name, {module, name: className}]) =>
      [name, {file: module.file, name: className}])),
    findCalls: (source, file) => extractApiCallSites(source, file, parser).sites
  };
}
