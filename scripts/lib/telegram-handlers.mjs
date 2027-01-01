import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {memberName, parseSchema, parseSource, ROOT, walk} from '../api-registry/extractor.mjs';
import {createRpcError} from '../../src/tests/telegramApi/errors.js';

export function checkHandlers(parser) {
  const dir = 'src/tests/telegramApi/namespaces';
  const {methods} = parseSchema(JSON.parse(readFileSync(join(ROOT, 'src/scripts/out/schema.json'), 'utf8')));
  const handlers = new Map();
  const issues = [];
  for(const file of readdirSync(join(ROOT, dir)).sort()) {
    if(file === 'index.js' || !file.endsWith('.js')) continue;
    const path = join(dir, file);
    const ast = parseSource(readFileSync(join(ROOT, path), 'utf8'), path, parser);
    const table = ast.program.body.find((node) => node.type === 'ExportDefaultDeclaration')?.declaration;
    if(!table) continue;
    if(table.type !== 'ObjectExpression') {
      issues.push(`${path}: export the Telegram API mock handlers as an object of schema methods`);
      continue;
    }
    for(const entry of table.properties) {
      const method = entry.key?.value ?? (!entry.computed && entry.key?.name);
      const location = `${path}:${entry.loc.start.line}`;
      if(!methods.has(method)) {
        issues.push(`${location}: unknown Telegram API mock method ${method}. Use a method in schema.json.`);
        continue;
      }
      if(handlers.has(method)) {
        issues.push(`${location}: duplicate Telegram API mock handler ${method}. Extend ${handlers.get(method)}.`);
      }
      handlers.set(method, location);
      walk(entry, (node) => {
        if(node.type === 'NewExpression' && node.callee.name === 'TelegramRpcError') {
          issues.push(`${path}:${node.loc.start.line}: use the handler's error function to validate the documented RPC error.`);
        }
        if(node.type !== 'CallExpression' || (node.callee.name ?? memberName(node.callee)) !== 'error') return;
        const [arg] = node.arguments;
        const type = arg?.type === 'TemplateLiteral' && !arg.expressions.length ? arg.quasis[0].value.cooked : arg?.value;
        if(typeof type !== 'string') return;
        try {
          createRpcError(method, type);
        } catch(err) {
          issues.push(`${path}:${node.loc.start.line}: ${err.message}`);
        }
      });
    }
  }
  return {issues: issues.concat(duplicateErrorEntries(parser, methods)), count: handlers.size};
}

function duplicateErrorEntries(parser, methods) {
  const dir = 'src/tests/telegramApi';
  const entries = new Map();
  const issues = [];
  for(const file of readdirSync(join(ROOT, dir)).filter((file) => /^errors\w*\.js$/.test(file)).sort()) {
    const path = join(dir, file);
    walk(parseSource(readFileSync(join(ROOT, path), 'utf8'), path, parser), (node) => {
      const method = node.type === 'ObjectProperty' && node.key.value;
      if(!methods.has(method)) return;
      const location = `${path}:${node.loc.start.line}`;
      if(entries.has(method)) issues.push(`${location}: duplicate error table for ${method}. Extend ${entries.get(method)}.`);
      entries.set(method, location);
    });
  }
  return issues;
}
