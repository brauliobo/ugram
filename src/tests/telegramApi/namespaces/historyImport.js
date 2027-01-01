import {peerKey} from '../world/entities';
import {canAdminister} from '../world/groups';
import {mediaOf} from '../world/media';

function destination({world, me, error}, input) {
  const peer = world.peerFromInput(me, input, error);
  if(peer.user_id) {
    if(!world.users.get(me).contacts.has(peer.user_id) || !world.users.get(peer.user_id).contacts.has(me)) {
      throw error('USER_NOT_MUTUAL_CONTACT');
    }
  } else if(!canAdminister(world.chats.get(peer.channel_id ?? peer.chat_id), me, 'change_info')) {
    throw error('CHAT_ADMIN_REQUIRED');
  }
  return peer;
}

function lookup({world, me, error}, input, id) {
  const peer = world.peerFromInput(me, input, error);
  const job = world.account(me).imports?.get(id);
  if(!job || job.started || peerKey(job.peer) !== peerKey(peer)) throw error('IMPORT_ID_INVALID');
  return job;
}

export default {
  'messages.checkHistoryImport'({import_head}, {error}) {
    const authors = new Set([...import_head.matchAll(/^\[.+?\] ([^:]+): /gm)].map((match) => match[1]));
    if(!authors.size) throw error('IMPORT_FORMAT_UNRECOGNIZED');
    return {_: 'messages.historyImportParsed', pFlags: authors.size > 2 ? {group: true} : {pm: true}};
  },

  'messages.checkHistoryImportPeer'({peer}, context) {
    const target = destination(context, peer);
    return {
      _: 'messages.checkedHistoryImportPeer',
      confirm_text: target.user_id ? 'Both participants will see these messages.' : 'Group members will see these messages.'
    };
  },

  'messages.initHistoryImport'({peer, file, media_count}, context) {
    const {world, me, error} = context;
    const target = destination(context, peer);
    const bytes = mediaOf(world).assembleUpload(me, file, error);
    if(!bytes.length || bytes.length > 32 * 1024 * 1024) throw error('IMPORT_FILE_INVALID');
    const imports = world.account(me).imports ??= new Map();
    const id = imports.size + 1;
    imports.set(id, {peer: target, bytes, count: media_count, attachments: new Map()});
    return {_: 'messages.historyImport', id};
  },

  'messages.uploadImportedMedia'({peer, import_id, media, file_name}, context) {
    const job = lookup(context, peer, import_id);
    if(job.attachments.size >= job.count) throw context.error('MEDIA_INVALID');
    const result = mediaOf(context.world).materializeInputMedia(context.me, media, context.error);
    job.attachments.set(file_name, result);
    return result;
  },

  'messages.startHistoryImport'({peer, import_id}, context) {
    const job = lookup(context, peer, import_id);
    if(job.attachments.size !== job.count) return false;
    job.started = true;
    return true;
  }
};
