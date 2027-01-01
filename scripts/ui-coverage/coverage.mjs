import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {basename, join} from 'node:path';
import {listProductionFiles, loadParser, parseSource, relativePosix, ROOT} from '../api-registry/extractor.mjs';
import {loadDomainContracts} from '../backend-boundary/contract.mjs';
import {isLayerSource, sourceLayer} from '../backend-boundary/layers.mjs';
import {createCallGraph} from './graph.mjs';
import {scanUiFile} from './uiCalls.mjs';

export const STATUS = Object.freeze({
  UI: 'ui',
  ORPHANED: 'orphaned',
  CONTRACT: 'contract',
  BACKGROUND: 'background',
  UNREACHED: 'unreached',
  EXCLUDED: 'excluded',
  MISSING: 'missing'
});

const UI_LAYERS = new Set(['ui', 'composition']);
const NO_NATIVE_API = Object.freeze({methods: [], excluded: new Map(), receivers: new Map(), findCalls: () => []});

async function loadDescription(provider, parser) {
  const path = `./providers/${provider}.mjs`;
  if(!existsSync(new URL(path, import.meta.url))) return NO_NATIVE_API;
  return (await import(path)).describeProvider(parser);
}

/** The UI files the app can load, following imports from the scripts of its pages. */
function loadedFiles(uiFiles) {
  const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html')).map((name) => readFileSync(join(ROOT, name), 'utf8'));
  const loaded = new Set(pages.flatMap((page) => [...page.matchAll(/\bsrc="\.?\/?(src\/[^"]+)"/g)].map((match) => match[1])));
  for(const file of loaded) for(const target of uiFiles.get(file)?.imports ?? []) if(target) loaded.add(target);
  return loaded;
}

function serviceFiles(graph, provider, domain) {
  const root = `src/backends/${provider}/`;
  const entry = graph.modules.get(root + 'index.js').members.get(domain)?.map((node) => node.refs[0]?.name)
  .map((name) => graph.resolve(root + 'index.js', name).file).find(Boolean);
  return [entry, `${root}services/${domain}.js`].filter((file) => graph.modules.has(file));
}

function findImplementation(graph, files, method) {
  for(const file of files) {
    const nodes = graph.modules.get(file).members.get(method);
    if(nodes) return nodes;
  }
}

export async function measureCoverage(provider) {
  const parser = loadParser();
  const description = await loadDescription(provider, parser);
  const {domains} = loadDomainContracts(ROOT, parser);
  const sources = listProductionFiles().map((path) => relativePosix(ROOT, path)).filter(isLayerSource)
  .map((file) => ({file, layer: sourceLayer(file), source: readFileSync(join(ROOT, file), 'utf8')}));

  const hostFiles = new Map(sources.filter(({file}) => /^src\/host\/\w+\.js$/.test(file))
  .map(({file}) => [`host.${basename(file, '.js')}`, file]));
  const targets = new Set([...domains.keys(), ...hostFiles.keys()]);
  const uiFiles = new Map(sources.filter(({layer}) => UI_LAYERS.has(layer))
  .map(({file, source}) => [file, scanUiFile(source, file, targets, parser)]));
  const loaded = loadedFiles(uiFiles);
  const uiCalls = new Map();
  const orphanedCalls = new Map();
  for(const [file, {calls}] of uiFiles) {
    const found = loaded.has(file) ? uiCalls : orphanedCalls;
    for(const {domain, method, line} of calls) {
      const key = `${domain}.${method}`;
      if(!found.has(key)) found.set(key, []);
      found.get(key).push(line ? `${file}:${line}` : file);
    }
  }

  const providerSources = sources.filter(({layer}) => layer === 'backends/' + provider);
  if(!providerSources.length) throw new Error(`Unknown provider "${provider}"`);
  const graph = createCallGraph(
    new Map([...providerSources, ...sources.filter(({layer}) => layer === 'host')].map(({file, source}) => [file, parseSource(source, file, parser)])),
    description.receivers
  );

  const contract = [...domains].flatMap(([domain, {allMembers}]) => {
    const files = serviceFiles(graph, provider, domain);
    return [...allMembers].map((method) => ({
      name: `${domain}.${method}`,
      group: domain,
      nodes: findImplementation(graph, files, method),
      uiCalls: uiCalls.get(`${domain}.${method}`) ?? [],
      orphanedCalls: orphanedCalls.get(`${domain}.${method}`) ?? []
    }));
  });

  const implemented = contract.filter(({nodes}) => nodes);
  const callSites = new Map();
  for(const {file, source} of providerSources) {
    for(const {method, line} of description.findCalls(source, file)) {
      if(!callSites.has(method)) callSites.set(method, []);
      callSites.get(method).push({node: graph.nodeAt(file, line), at: `${file}:${line}`});
    }
  }

  const hostEntries = [...hostFiles].flatMap(([area, file]) => [...graph.modules.get(file).members]
  .map(([method, nodes]) => ({name: `${area}.${method}`, nodes, uiCalls: uiCalls.get(`${area}.${method}`) ?? [], orphanedCalls: []})));
  const entries = [...implemented, ...hostEntries];
  const contractNames = new Map(entries.flatMap(({name, nodes}) => nodes.map((node) => [node, name])));
  const reached = [
    [STATUS.UI, graph.reach(entries.filter((entry) => entry.uiCalls.length).flatMap(({nodes}) => nodes))],
    [STATUS.ORPHANED, graph.reach(implemented.filter((entry) => entry.orphanedCalls.length).flatMap(({nodes}) => nodes))],
    [STATUS.CONTRACT, graph.reach(implemented.flatMap(({nodes}) => nodes))],
    [STATUS.BACKGROUND, graph.reach(graph.nodes.filter(({name}) => /^(module scope|constructor|after)$/.test(name)))]
  ];

  function classify({name, group}) {
    const sites = callSites.get(name);
    const reason = description.excluded.get(name);
    if(!sites) return {name, group, status: reason ? STATUS.EXCLUDED : STATUS.MISSING, reason};
    const calls = sites.map(({at}) => at);
    for(const [status, paths] of reached) {
      if(status !== STATUS.UI && reason) return {name, group, status: STATUS.EXCLUDED, calls, reason};
      const site = sites.find(({node}) => paths.has(node));
      if(!site) continue;
      const path = [];
      for(let node = site.node; node; node = paths.get(node)) path.unshift(node);
      return {name, group, status, calls, through: contractNames.get(path[0]), path: path.map((node) => node.name)};
    }
    return {name, group, status: STATUS.UNREACHED, calls};
  }

  return {
    provider,
    title: description.title,
    contract: contract.map(({nodes, ...entry}) => ({...entry, implemented: !!nodes})),
    native: description.methods.map(classify)
  };
}
