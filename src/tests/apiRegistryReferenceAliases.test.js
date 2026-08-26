import {buildRegistry, parseExclusions, parseSchema} from '../../scripts/api-registry.mjs';

function references(method) {
  return {
    sources: {telegramswift: {client: 'telegramswift', source: 'reference', layer: 229}},
    methods: new Map([[method, [{client: 'telegramswift', reference_method: method, layer: 229, call_sites: []}]]])
  };
}

describe('API registry reference aliases', () => {
  it('folds renamed forum calls into the layer-228 messages owner', () => {
    const schema = parseSchema({
      layer: 228,
      API: {methods: [{id: 1, method: 'messages.editForumTopic', type: 'Updates'}]}
    });
    const registry = buildRegistry({
      schema,
      sourceSites: [],
      references: references('channels.editForumTopic'),
      exclusions: parseExclusions([]),
      sourceFileCount: 0
    });
    const method = registry.methods.find(record => record.method === 'messages.editForumTopic');
    expect(method.reference_clients).toEqual(['telegramswift']);
    expect(method.references[0].reference_method).toBe('channels.editForumTopic');
    expect(registry.summary.reference_only).toBe(0);
  });

  it('keeps a renamed call visible when the target layer has no equivalent', () => {
    const schema = parseSchema({
      layer: 228,
      API: {methods: [{id: 1, method: 'messages.getHistory', type: 'messages.Messages'}]}
    });
    const registry = buildRegistry({
      schema,
      sourceSites: [],
      references: references('channels.editForumTopic'),
      exclusions: parseExclusions([]),
      sourceFileCount: 0
    });
    expect(registry.methods.find(record => record.method === 'channels.editForumTopic').tags)
      .toEqual(['excluded', 'reference-only']);
  });
});
