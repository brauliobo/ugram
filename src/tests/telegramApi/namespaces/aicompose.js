import {extrasFor, savedTonesFor} from '../world/extras';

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
  'messages.composeMessageWithAI'({text, tone, translate_to_lang, pFlags}, {world}) {
    const style = tone && findTone(world, tone);
    const match = extrasFor(world).compositions.find((entry) =>
      entry.source === text.text && entry.tone === style?.id && !!entry.proofread === !!pFlags?.proofread &&
      entry.language === translate_to_lang && !!entry.emojify === !!pFlags?.emojify
    );
    if(!match || (tone && !style)) throw new Error('Unseeded AI composition');
    return {
      _: 'messages.composedMessageWithAI',
      pFlags: {},
      result_text: {_: 'textWithEntities', text: match.result, entities: match.entities || []},
      diff_text: match.diff && {_: 'textWithEntities', text: match.diff, entities: match.diffEntities || []}
    };
  },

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
