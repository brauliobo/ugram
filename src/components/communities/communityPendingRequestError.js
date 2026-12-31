import {toastNew} from '@components/toast';
import backend from '@backend';

export default async function showCommunityRequestError(options) {
  if(options.error.type === 'COMMUNITY_PEERS_TOO_MUCH') {
    try {
      const isBot = !!options.peerId?.isUser();
      const limit = await backend.communities.getPeersLimit(isBot);
      toastNew({
        langPackKey: isBot ? 'Community.BotPeersLimit' : 'Community.PeersLimit',
        langPackArguments: [limit]
      });
      return;
    } catch{
      // Fall through to the request error below.
    }
  }
  toastNew({
    langPackKey: options.error.type === 'CHAT_ADMIN_REQUIRED' ?
      'Community.AdminRequired' :
      'Community.RequestFailed'
  });
}
