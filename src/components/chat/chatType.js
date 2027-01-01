import backend from '@backend';
import {RichBlockKind, RichListItemKind} from '@backend/model';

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

    const blockKind = backend.model.richDocument.blockKind(block);
    if(blockKind === RichBlockKind.LIST || blockKind === RichBlockKind.ORDERED_LIST) {
      return (block.items || []).some((item) => {
        const itemKind = backend.model.richDocument.listItemKind(item);
        return backend.model.richDocument.isListItemCheckbox(item) || (
          (itemKind === RichListItemKind.BLOCKS || itemKind === RichListItemKind.ORDERED_BLOCKS) &&
          hasCheckboxBlocks(item.blocks)
        );
      });
    }

    if(blockKind === RichBlockKind.DETAILS || blockKind === RichBlockKind.BLOCKQUOTE_BLOCKS) {
      return hasCheckboxBlocks(block.blocks);
    }

    if(blockKind === RichBlockKind.COVER) {
      return hasCheckboxBlocks([block.cover]);
    }

    return false;
  });
}

export function isNonHistoryChatType(type) {
  return type === ChatType.Scheduled || type === ChatType.Logs || type === ChatType.Static;
}

export function getNonHistoryStore(type, message) {
  if(type === ChatType.Scheduled || backend.model.message.isScheduled(message)) return ChatType.Scheduled;
  if(isNonHistoryChatType(type)) return type;
  if(message && backend.model.message.isEphemeral(message)) return 'ephemeral';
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
  const richMessage = backend.model.message.richDocument(message);
  return type !== ChatType.Search &&
    isHistoryMessage(type, message) &&
    !(richMessage && hasCheckboxBlocks(richMessage.blocks));
}

/** Whether a message a chat of this type quotes, pins or acts on is shown translated, as its bubble is */
export function translatesMessage(type, message) {
  return !backend.model.message.isOut(message) || translatesOwnMessage(type, message);
}
