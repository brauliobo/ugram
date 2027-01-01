import {BackendErrorKind} from '@backend/model';
import {toastNew} from '@components/toast';
import backend from '@backend';

export default async function showCommunityRequestError(options) {
  if(backend.model.error.kind(options.error) === BackendErrorKind.COMMUNITY_LIMIT) {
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
    langPackKey: backend.model.error.kind(options.error) === BackendErrorKind.ADMIN_REQUIRED ?
      'Community.AdminRequired' :
      'Community.RequestFailed'
  });
}
