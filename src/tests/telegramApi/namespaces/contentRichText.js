import {deepLinksOf, webPagesOf} from '../world/contentRichText';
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

  'messages.getRichMessage'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, id);
    if(!message) {
      throw error('MESSAGE_ID_INVALID');
    }
    return messagesResult({world, me}, target, [message], 1);
  },

  'help.getDeepLinkInfo'({path}, {world}) {
    const info = deepLinksOf(world).get(path);
    if(!info) {
      return {_: 'help.deepLinkInfoEmpty'};
    }
    return {
      _: 'help.deepLinkInfo',
      pFlags: {},
      message: info.message,
      entities: info.entities
    };
  }
};
