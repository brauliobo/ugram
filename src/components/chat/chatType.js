import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';

export var ChatType;
(function(ChatType) {
  ChatType['Chat'] = 'chat';
  ChatType['Pinned'] = 'pinned';
  ChatType['Discussion'] = 'discussion';
  ChatType['Scheduled'] = 'scheduled';
  ChatType['Stories'] = 'stories';
  ChatType['Saved'] = 'saved';
  ChatType['Search'] = 'search';
  ChatType['Static'] = 'static';
  ChatType['Logs'] = 'logs';
})(ChatType || (ChatType = {}));

function hasCheckboxBlocks(blocks) {
  if(!Array.isArray(blocks)) {
    return false;
  }

  return blocks.some((block) => {
    if(!block) {
      return false;
    }

    if(block._ === 'pageBlockList' || block._ === 'pageBlockOrderedList') {
      return (block.items || []).some((item) => {
        return !!item?.pFlags?.checkbox || (
          (item?._ === 'pageListItemBlocks' || item?._ === 'pageListOrderedItemBlocks') &&
          hasCheckboxBlocks(item.blocks)
        );
      });
    }

    if(block._ === 'pageBlockDetails' || block._ === 'pageBlockBlockquoteBlocks') {
      return hasCheckboxBlocks(block.blocks);
    }

    if(block._ === 'pageBlockCover') {
      return hasCheckboxBlocks([block.cover]);
    }

    return false;
  });
}

export function isNonHistoryChatType(type) {
  return type === ChatType.Scheduled || type === ChatType.Logs || type === ChatType.Static;
}

export function getNonHistoryStore(type, message) {
  if(type === ChatType.Scheduled || message?.pFlags?.is_scheduled) return ChatType.Scheduled;
  if(isNonHistoryChatType(type)) return type;
  if(message && isEphemeralMessage(message)) return 'ephemeral';
}

export function isHistoryMessage(type, message) {
  return !getNonHistoryStore(type, message);
}

/**
 * Whether one's own message a chat of this type shows is translated while its peer's translation is on, as the others'
 * are: a search shows messages as they are, and the server translates by the message's id, under which it has another
 * message or none outside the history (a scheduled message, an admin log's revision, an ephemeral stand-in). A checklist
 * of one's own stays as written: a translated one cannot be ticked.
 */
export function translatesOwnMessage(type, message) {
  return type !== ChatType.Search &&
    isHistoryMessage(type, message) &&
    !(message?.rich_message && hasCheckboxBlocks(message.rich_message.blocks));
}

/** Whether a message a chat of this type quotes, pins or acts on is shown translated, as its bubble is */
export function translatesMessage(type, message) {
  return !message?.pFlags?.out || translatesOwnMessage(type, message);
}
