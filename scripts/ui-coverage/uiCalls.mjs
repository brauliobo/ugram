import {parse} from '@vue/compiler-sfc';
import {memberName, parseSource, walk} from '../api-registry/extractor.mjs';
import {moduleSpecifier} from '../backend-boundary/layers.mjs';
import {resolveImport} from '../check-worker-boundary.mjs';

const isView = (node) => /backend$/i.test(node?.name ?? '') ||
  /^(for|forAccount)$/.test(memberName(node?.callee) ?? '') ||
  (memberName(node) === 'all' && isView(node.object));

function calledDomain(node, domains) {
  const name = memberName(node);
  const domain = node.object?.name === 'host' ? `host.${name}` : isView(node.object) && name;
  if(domains.has(domain)) return domain;
}

function scanScript(source, file, domains, parser) {
  const calls = [];
  const imports = [];
  walk(parseSource(source, file, parser).program, (node, ancestors) => {
    const specifier = moduleSpecifier(node, file);
    if(specifier) imports.push(resolveImport(specifier, file));
    const domain = calledDomain(node, domains);
    if(!domain) return;
    const method = memberName(ancestors.at(-1));
    if(!method) throw new Error(`Call ${domain} methods directly in ${file}:${node.loc.start.line} so coverage can follow them`);
    calls.push({domain, method, file, line: node.loc.start.line});
  });
  return {calls, imports};
}

/** The imports of a UI file and every `backend.<domain>.<method>` it uses, in account views and templates too. */
export function scanUiFile(source, file, domains, parser) {
  if(!file.endsWith('.vue')) return scanScript(source, file, domains, parser);
  const {descriptor} = parse(source, {filename: file});
  const scripts = [descriptor.script, descriptor.scriptSetup].filter(Boolean)
  .map(({content}) => scanScript(content, file, domains, parser));
  const template = descriptor.template?.content ?? '';
  const templateCalls = [...template.matchAll(/\b\w*[bB]ackend\.(\w+)\.(\w+)/g)].filter(([, domain]) => domains.has(domain))
  .map(([, domain, method]) => ({domain, method, file}));
  return {calls: [...scripts.flatMap(({calls}) => calls), ...templateCalls], imports: scripts.flatMap(({imports}) => imports)};
}
