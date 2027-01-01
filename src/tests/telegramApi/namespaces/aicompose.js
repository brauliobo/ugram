import {extrasFor, savedTonesFor} from '../world/others';

function findTone(world, input) {
  const tones = [...extrasFor(world).tones.values()];
  if(input?._ === 'inputAiComposeToneSlug') {
    return tones.find((t) => t.slug === input.slug);
  }
  if(input?._ === 'inputAiComposeToneID') {
    return tones.find((t) => String(t.id) === String(input.id));
  }
  return undefined;
}

export default {
  'aicompose.getTones'(_params, {world, me}) {
    const saved = savedTonesFor(world, me);
    const list = [...extrasFor(world).tones.values()].filter((t) => saved.has(String(t.id)) || t.pFlags?.creator);
    return {
      _: 'aicompose.tones',
      hash: list.length,
      tones: list,
      users: []
    };
  },

  'aicompose.getTone'({tone}, {world}) {
    const found = findTone(world, tone);
    return {
      _: 'aicompose.tones',
      hash: found ? 1 : 0,
      tones: found ? [found] : [],
      users: []
    };
  },

  'aicompose.getToneExample'({tone}, {world}) {
    const found = findTone(world, tone);
    return found?.example_english || {
      _: 'aiComposeToneExample',
      from: {_: 'textWithEntities', text: 'Before', entities: []},
      to: {_: 'textWithEntities', text: 'After', entities: []}
    };
  },

  'aicompose.saveTone'({tone, unsave}, {world, me}) {
    const found = findTone(world, tone);
    const saved = savedTonesFor(world, me);
    if(found) {
      if(unsave) saved.delete(String(found.id));
      else saved.add(String(found.id));
    }
    return true;
  }
};
