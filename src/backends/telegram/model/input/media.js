import {InputMediaKind, ReplyTargetKind} from '@backend/model/input.js';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';

export function todoItem({id, text, entities} = {}) {
  return {
    _: 'todoItem',
    id,
    title: {
      _: 'textWithEntities',
      text: text || '',
      entities: entities || []
    }
  };
}

export function media(spec) {
  if(!spec || !spec.kind) {
    throw new Error('media input requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case InputMediaKind.DOCUMENT: {
      if(!spec.document) {
        throw new Error('document media input requires a resolved document entity');
      }
      return {
        _: 'inputMediaDocument',
        id: getDocumentInput(spec.document),
        pFlags: {
          spoiler: spec.spoiler || undefined
        }
      };
    }
    case InputMediaKind.STORY:
      return {
        _: 'inputMediaStory',
        ...(spec.peer !== undefined ? {peer: spec.peer} : {}),
        ...(spec.peerId !== undefined ? {peerId: spec.peerId} : {}),
        id: spec.id
      };
    case InputMediaKind.TODO:
      return {
        _: 'inputMediaTodo',
        todo: {
          _: 'todoList',
          pFlags: {
            others_can_append: spec.othersCanAppend || undefined,
            others_can_complete: spec.othersCanComplete || undefined
          },
          title: {
            _: 'textWithEntities',
            text: spec.title || '',
            entities: spec.titleEntities || []
          },
          list: (spec.tasks || []).map((task, index) => ({
            _: 'todoItem',
            id: task.id ?? (index + 1),
            title: {
              _: 'textWithEntities',
              text: task.text || '',
              entities: task.entities || []
            }
          }))
        }
      };
    case InputMediaKind.WEB_PAGE:
      return {
        _: 'inputMediaWebPage',
        pFlags: {
          force_large_media: spec.forceLargeMedia || undefined,
          force_small_media: spec.forceSmallMedia || undefined,
          optional: spec.optional === false ? undefined : true
        },
        url: spec.url
      };
    default:
      throw new Error(`Unknown input media kind: ${spec.kind}`);
  }
}

export function replyTarget(spec) {
  if(!spec || !spec.kind) {
    throw new Error('replyTarget requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case ReplyTargetKind.MESSAGE: {
      const out = {
        _: 'inputReplyToMessage',
        reply_to_msg_id: spec.replyToMsgId
      };
      if(spec.topMsgId !== undefined) out.top_msg_id = spec.topMsgId;
      if(spec.replyToPeer !== undefined) out.reply_to_peer_id = spec.replyToPeer;
      if(spec.monoforumPeer !== undefined) out.monoforum_peer_id = spec.monoforumPeer;
      if(spec.pollOption !== undefined) out.poll_option = spec.pollOption;
      if(spec.quote) {
        out.quote_text = spec.quote.text;
        out.quote_entities = spec.quote.entities;
        out.quote_offset = spec.quote.offset;
      }
      return out;
    }
    case ReplyTargetKind.EPHEMERAL_MESSAGE:
      return {
        _: 'inputReplyToEphemeralMessage',
        reply_to_msg_id: spec.replyToMsgId
      };
    case ReplyTargetKind.STORY:
      return {
        _: 'inputReplyToStory',
        peer: spec.peer,
        story_id: spec.storyId
      };
    default:
      throw new Error(`Unknown replyTarget kind: ${spec.kind}`);
  }
}
