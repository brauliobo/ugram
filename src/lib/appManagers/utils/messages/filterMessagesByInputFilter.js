import matchUrl from '@lib/richTextProcessor/matchUrl';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import {SearchFilterKind} from '@backend/model/input.js';
export default function filterMessagesByInputFilter({ inputFilter, messages, limit, savedReaction }) {
    var _a;
    if ((inputFilter === 'inputMessagesFilterEmpty' || inputFilter === SearchFilterKind.EMPTY) && !savedReaction) {
        return messages.slice(0, limit);
    }
    const foundMsgs = [];
    if (!messages.length) {
        return foundMsgs;
    }
    let filtering = true;
    const neededContents = {}, neededDocTypes = [], 
    // excludeDocTypes: MyDocument['type'][] = [],
    neededFlags = [];
    switch (inputFilter) {
        case 'inputMessagesFilterPhotos':
        case SearchFilterKind.PHOTOS:
            neededContents['messageMediaPhoto'] = true;
            break;
        case 'inputMessagesFilterPhotoVideo':
        case SearchFilterKind.PHOTO_VIDEO:
            neededContents['messageMediaPhoto'] = true;
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('video');
            break;
        case 'inputMessagesFilterVideo':
        case SearchFilterKind.VIDEO:
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('video');
            break;
        case 'inputMessagesFilterDocument':
        case SearchFilterKind.DOCUMENT:
            neededContents['messageMediaDocument'] = true;
            // excludeDocTypes.push('video');
            neededDocTypes.push(undefined, 'photo', 'pdf');
            break;
        case 'inputMessagesFilterVoice':
        case SearchFilterKind.VOICE:
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('voice');
            break;
        case 'inputMessagesFilterRoundVoice':
        case SearchFilterKind.ROUND_VOICE:
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('round', 'voice');
            break;
        case 'inputMessagesFilterRoundVideo':
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('round');
            break;
        case 'inputMessagesFilterMusic':
        case SearchFilterKind.MUSIC:
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('audio');
            break;
        case 'inputMessagesFilterUrl':
        case SearchFilterKind.URL:
            neededContents['url'] = true;
            break;
        case 'inputMessagesFilterChatPhotos':
        case SearchFilterKind.CHAT_PHOTOS:
            neededContents['avatar'] = true;
            break;
        case 'inputMessagesFilterPinned':
        case SearchFilterKind.PINNED:
            neededFlags.push('pinned');
            break;
        /* case 'inputMessagesFilterMyMentions':
        neededContents['mentioned'] = true;
        break; */
        default:
            filtering = false;
            break;
        /* return Promise.resolve({
          count: 0,
          next_rate: 0,
          history: [] as number[]
        }); */
    }
    if (!filtering && !(savedReaction === null || savedReaction === void 0 ? void 0 : savedReaction.length)) {
        return foundMsgs;
    }
    for (let i = 0, length = messages.length; i < length; ++i) {
        const message = messages[i];
        if (!message)
            continue;
        // || (neededContents['mentioned'] && message.totalEntities.find((e: any) => e._ === 'messageEntityMention'));
        let found = !filtering;
        if (neededFlags === null || neededFlags === void 0 ? void 0 : neededFlags.some((flag) => message.pFlags[flag])) {
            found = true;
        }
        else if (message._ === 'message') {
            if (message.media && neededContents[message.media._] && !message.media.ttl_seconds /*  && !message.fwd_from */) {
                const doc = message.media.document;
                if (doc &&
                    ((neededDocTypes.length && !neededDocTypes.includes(doc.type)) /*  ||
                    excludeDocTypes.includes(doc.type) */)) {
                    continue;
                }
                found = true;
            }
            else if (neededContents['url'] && message.message) {
                const goodEntities = ['messageEntityTextUrl', 'messageEntityUrl'];
                if (message.totalEntities.find((e) => goodEntities.includes(e._)) || matchUrl(message.message)) {
                    found = true;
                }
            }
            if (found && savedReaction) {
                const results = (_a = message.reactions) === null || _a === void 0 ? void 0 : _a.results;
                found = results ? savedReaction.every((reaction) => {
                    return results.some((reactionCount) => reactionsEqual(reactionCount.reaction, reaction));
                }) : false;
            }
        }
        else if (neededContents['avatar'] &&
            message.action &&
            [
                'messageActionChannelEditPhoto',
                'messageActionChatEditPhoto',
                'messageActionChannelEditVideo',
                'messageActionChatEditVideo'
            ].includes(message.action._)) {
            found = true;
        }
        if (found && foundMsgs.push(message) >= limit) {
            break;
        }
    }
    return foundMsgs;
}
