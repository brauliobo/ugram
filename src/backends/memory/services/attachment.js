import {DocumentKind, MediaKind} from '@backend/model';
import readBlobAsDataURL from '@helpers/blob/readBlobAsDataURL';
import {MEMORY_ENTITY_TYPES, makeMemoryDocument, makeMemoryMediaEnvelope, makeMemoryPhoto} from '../entities';

function documentKind({file, isMedia, isVoiceMessage, isRoundMessage}) {
  if(isVoiceMessage) return DocumentKind.VOICE;
  if(isRoundMessage) return DocumentKind.ROUND_VIDEO;
  if(file.type.startsWith('audio/') || file.type === 'video/ogg') return DocumentKind.AUDIO;
  if(isMedia && file.type.startsWith('video/')) return DocumentKind.VIDEO;
  return DocumentKind.FILE;
}

async function prepareAsset(options) {
  const {file, width, height, isMedia, duration, waveform, thumb} = options;
  if(file?.entityType === MEMORY_ENTITY_TYPES.PHOTO || file?.entityType === MEMORY_ENTITY_TYPES.DOCUMENT) return file;
  if(!(file instanceof Blob)) throw new TypeError('Expected an attachment file, photo or document');
  const url = await readBlobAsDataURL(file);
  if(!url) throw new Error('Cannot read attachment');
  const fields = {id: crypto.randomUUID(), width, height, url, mimeType: file.type, fileName: file.name};
  if(isMedia && file.type.startsWith('image/')) return makeMemoryPhoto(fields);
  return makeMemoryDocument({
    ...fields,
    documentKind: documentKind(options),
    duration,
    waveform: waveform && Array.from(waveform),
    thumb
  });
}

export async function prepareAttachment(options) {
  const asset = await prepareAsset(options);
  const mediaKind = asset.entityType === MEMORY_ENTITY_TYPES.PHOTO ? MediaKind.PHOTO : MediaKind.DOCUMENT;
  return makeMemoryMediaEnvelope({mediaKind, asset, spoiler: options.spoiler});
}
