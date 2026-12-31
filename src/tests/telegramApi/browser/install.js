// `vite.integration.config.mjs` adds this to the MTProto worker; no build contains it.
import {installTransport} from '../transport';
import {blockNetwork} from '../../fakes/network';
import {webSocketLink} from './webSocketLink';

const port = new URLSearchParams(location.search).get('telegramApi');
if(!port) {
  throw new Error('Open the app with ?telegramApi=<port of the mock server>');
}

const link = webSocketLink(`ws://127.0.0.1:${port}`);
blockNetwork(link.fail);
installTransport(link);
