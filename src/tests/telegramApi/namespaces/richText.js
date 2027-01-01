import {extrasFor} from '../world/extras';
import {webPagesOf} from '../world/richText';
import {messagesResult} from './pages';

export default {
  'messages.getWebPage'({url}, {world, me, error}) {
    const webpage = webPagesOf(world).get(url);
    if(!webpage) {
      throw error('WEBPAGE_NOT_FOUND');
    }
    return {
      _: 'messages.webPage',
      webpage,
      ...world.peersIn(me, webpage)
    };
  },

  'messages.translateRichMessage'({peer, id, to_lang}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const result = id.map((mid) => {
      const source = world.message(me, target, mid).richMessage;
      return {...source, blocks: source.blocks.map((block) => ({
        ...block, text: {...block.text, text: world.translations.get(block.text.text)[to_lang]}
      }))};
    });
    return {_: 'messages.translatedRichMessage', result};
  },

  'messages.composeRichMessageWithAI'({text, pFlags}, {world}) {
    const blocks = text.blocks.map((block) => {
      const entry = extrasFor(world).compositions.find((item) =>
        item.source === block.text.text && item.proofread === pFlags.proofread);
      if(!entry) throw new Error('Unseeded rich composition');
      return {...block, text: {...block.text, text: entry.result}};
    });
    return {
      _: 'messages.composedRichMessageWithAI',
      result: {_: 'richMessage', pFlags: {}, photos: [], documents: [], blocks}
    };
  },

  'messages.getRichMessage'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, id);
    if(!message) {
      throw error('MESSAGE_ID_INVALID');
    }
    return messagesResult({world, me}, target, [message], 1);
  }
};
