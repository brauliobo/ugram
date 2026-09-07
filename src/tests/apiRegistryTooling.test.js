import {
  buildRegistry,
  buildDiff,
  extractApiCallSites,
  extractMethodBody,
  finiteStrings,
  findHotPathManagerReadAwaits,
  findUiAcknowledgedReads,
  findUiRawInvokes,
  parseArgs,
  parseExclusions,
  parseSchema,
  validateRegistry
} from '../../scripts/api-registry.mjs';

describe('API registry tooling', () => {
  it('normalizes schema methods and rejects malformed or duplicate entries', () => {
    const schema = parseSchema({
      layer: 228,
      API: {
        methods: [
          {id: 1, method: 'messages.getHistory', type: 'messages.Messages'},
          {id: 2, method: 'ping', type: 'Pong'}
        ]
      }
    });

    expect(schema.layer).toBe(228);
    expect(schema.methods.get('messages.getHistory').result_type).toBe('messages.Messages');
    expect(schema.methods.get('ping').namespace).toBe('(root)');
    expect(() => parseSchema({layer: 228, API: {methods: [{method: 'messages.getHistory'}, {method: 'messages.getHistory'}]}})).toThrow('duplicate schema method');
    expect(() => parseSchema({layer: 228, API: {methods: [{method: 'not a method'}]}})).toThrow('invalid schema method');
  });

  it('expands finite conditional, logical, and template expressions', () => {
    expect(finiteStrings({
      type: 'ConditionalExpression',
      consequent: {type: 'StringLiteral', value: 'messages.getHistory'},
      alternate: {type: 'StringLiteral', value: 'messages.search'}
    })).toEqual(['messages.getHistory', 'messages.search']);
    expect(finiteStrings({
      type: 'TemplateLiteral',
      expressions: [{type: 'Identifier', name: 'verb'}],
      quasis: [{value: {cooked: 'messages.'}}, {value: {cooked: ''}}]
    }, new Map([['verb', ['getHistory', 'search']]]))).toEqual(['messages.getHistory', 'messages.search']);
  });

  it('tags direct, indirect, and dynamic manager calls', () => {
    const {sites, unresolved} = extractApiCallSites(`
      const method = enabled ? 'messages.getHistory' : 'messages.search';
      this.apiManager.invokeApi(method, {});
      this.apiManager.invokeApiSingleProcess({method: 'messages.getReplies', params: {}});
    `, 'src/lib/appManagers/example.js');

    expect(unresolved).toEqual([]);
    expect(sites.map(site => site.method)).toEqual([
      'messages.getHistory',
      'messages.search',
      'messages.getReplies'
    ]);
    expect(sites[0].tags).toEqual(['used', 'indirect', 'dynamic']);
    expect(sites[2].tags).toEqual(['used', 'indirect']);
  });

  it('records owning class and method contexts for manager callsites', () => {
    const {sites} = extractApiCallSites(`
      class AppMessagesManager {
        async sendHistory() {
          return this.apiManager.invokeApi('messages.getHistory', {});
        }
      }
    `, 'src/lib/appManagers/appMessagesManager.js');

    expect(sites[0].context).toEqual({
      kind: 'manager',
      file: 'src/lib/appManagers/appMessagesManager.js',
      class: 'AppMessagesManager',
      method: 'sendHistory'
    });
  });

  it('records literal networker wrapApiCall sites as transport uses', () => {
    const {sites, unresolved} = extractApiCallSites(`
      class MTPNetworker {
        bind() {
          this.wrapApiCall('auth.bindTempAuthKey', {});
        }
      }
    `, 'src/lib/mtproto/networker.js');

    expect(unresolved).toEqual([]);
    expect(sites.map(site => site.method)).toEqual(['auth.bindTempAuthKey']);
    expect(sites[0].tags).toEqual(['used', 'transport']);
    expect(sites[0].call_kind).toBe('wrapApiCall');
  });

  it('extracts a method body for chat-open read-await checks', () => {
    expect(extractMethodBody(`
class Chat {
  finishPeerChange() {
    return readChatChromeSnapshot(1);
  }
}
    `, 'finishPeerChange')).toContain('readChatChromeSnapshot');
    expect(findHotPathManagerReadAwaits()).toEqual([]);
    expect(findUiAcknowledgedReads()).toEqual([]);
  });

  it('finds UI raw invokeApi calls independently of API extraction', () => {
    expect(findUiRawInvokes('// apiManager.invokeApi(\'messages.fake\');\nconst text = "invokeApi(\\\'messages.fake\\\')";\napiManager.invokeApi(\'messages.getHistory\');', 'src/components/example.js')).toEqual([
      {path: 'src/components/example.js', line: 3, call_kind: 'invokeApi'}
    ]);
    expect(findUiRawInvokes('apiManager.invokeApi(\'messages.getHistory\');', 'src/lib/example.js')).toEqual([]);
  });

  it('marks excluded and reference-only methods and reports drift', () => {
    const schema = parseSchema({
      layer: 228,
      API: {methods: [{id: 1, method: 'messages.getHistory', type: 'messages.Messages'}]}
    });
    const registry = buildRegistry({
      schema,
      sourceSites: [{method: 'messages.unknown', path: 'src/lib/example.js', line: 3, tags: ['used']}],
      references: {
        sources: {tdesktop: {client: 'tdesktop', source: 'reference', layer: 229}},
        methods: new Map([['messages.getHistory', [{client: 'tdesktop', layer: 229, call_sites: []}]], ['messages.future', [{client: 'tdesktop', layer: 229, call_sites: []}]]])
      },
      exclusions: parseExclusions([{method: 'messages.getHistory', reason: 'not exposed in this client'}]),
      sourceFileCount: 1
    });

    expect(registry.methods.find(method => method.method === 'messages.getHistory').tags).toEqual(['excluded']);
    expect(registry.methods.find(method => method.method === 'messages.future').tags).toEqual(['excluded', 'reference-only']);
    expect(validateRegistry(registry)).toEqual(['unknown API methods: messages.unknown']);
    expect(registry.summary).toMatchObject({schema_methods: 1, excluded: 2, reference_only: 1});
  });

  it('diffs schema and usage status changes for fast refresh reviews', () => {
    const diff = buildDiff({
      schema: {layer: 229},
      input_hash: 'next',
      methods: [
        {method: 'messages.new', status: 'unused', tags: ['unused']},
        {method: 'messages.getHistory', status: 'used', tags: ['used']}
      ]
    }, {
      schema: {layer: 228},
      input_hash: 'old',
      methods: [
        {method: 'messages.old', status: 'unused', tags: ['unused']},
        {method: 'messages.getHistory', status: 'unused', tags: ['unused']}
      ]
    });

    expect(diff).toMatchObject({
      from_layer: 228,
      to_layer: 229,
      added: ['messages.new'],
      removed: ['messages.old'],
      status_changed: [{method: 'messages.getHistory', from: 'unused', to: 'used'}]
    });
  });

  it('accepts the package-manager separator after the diff flag', () => {
    const options = parseArgs(['--diff', '--', 'api-registry.previous.json']);
    expect(options.format).toBe('diff');
    expect(options.diff).toMatch(/api-registry\.previous\.json$/);
  });
});
