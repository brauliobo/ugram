import backend from '@backend';
import {initAudioReadStateSync} from '@components/audio';
import {scheduleReactionEffectsWarmUp} from '@components/chat/reaction';
import {initReactionsSync} from '@components/chat/reactions';
import {initRepliesSync} from '@components/chat/replies';
import {initPeerTitlesSync} from '@components/peerTitle';
import {initDocumentDownloadsSync} from '@components/wrappers/document';

export function registerImListeners() {
  initAudioReadStateSync();
  if(backend.supports('reactions')) initReactionsSync();
  initRepliesSync();
  initPeerTitlesSync();
  initDocumentDownloadsSync();
  if(backend.supports('reactions.effects')) scheduleReactionEffectsWarmUp();
}
