import backend from '@backend';
import {DocumentKind, MediaKind} from '@backend/model';
import {getPlatformDownloads} from '@/ugram/platform';
import {appSettings} from '@stores/appSettings';
import {toastNew} from '@components/toast';

export function canAutoSave() {
  return backend.supports('files.autoSave') && typeof getPlatformDownloads()?.saveToDownloads === 'function';
}

export function autoSaveScope(peer) {
  if(backend.model.peer.isUser(peer)) return 'private';
  return backend.model.peer.isBroadcast(peer) ? 'channels' : 'groups';
}

export async function saveIncomingMedia(downloads, message) {
  if(!appSettings.autoSaveToDownloads?.[backend.session.peekMyId()]) return;
  const model = backend.model.message;
  const attachment = model.attachment(message);
  const kind = backend.model.media.kind(attachment);
  if(kind !== MediaKind.PHOTO && kind !== MediaKind.DOCUMENT) return;
  const peerId = model.peerId(message);
  const peer = backend.peers.peek(peerId);
  if(model.isOut(message) || !model.canForward(message, peer) || model.isSensitive(message) ||
    model.autoDeletePeriod(message) || backend.model.media.isSpoiler(attachment)) return;
  const media = model.media(message, true);
  const video = kind === MediaKind.DOCUMENT;
  if(video && backend.model.media.documentKind(media) !== DocumentKind.VIDEO) return;
  try {
    const settings = await backend.files.getAutoSaveSettings();
    const policy = settings.exceptions.find((item) => item.peerId === peerId) || settings[autoSaveScope(peer)];
    if(video ? policy.videos && media.size <= policy.videoLimit : policy.photos) {
      await downloads.downloadToDisc({media, peerId, mid: model.id(message)});
    }
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  }
}
