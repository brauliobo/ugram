import matchUrl from '@lib/richTextProcessor/matchUrl';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
export default function filterMessagesByInputFilter({ inputFilter, messages, limit, savedReaction }) {
    var _a;
    if (inputFilter === 'inputMessagesFilterEmpty' && !savedReaction) {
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
            neededContents['messageMediaPhoto'] = true;
            break;
        case 'inputMessagesFilterPhotoVideo':
            neededContents['messageMediaPhoto'] = true;
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('video');
            break;
        case 'inputMessagesFilterVideo':
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('video');
            break;
        case 'inputMessagesFilterDocument':
            neededContents['messageMediaDocument'] = true;
            // excludeDocTypes.push('video');
            neededDocTypes.push(undefined, 'photo', 'pdf');
            break;
        case 'inputMessagesFilterVoice':
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('voice');
            break;
        case 'inputMessagesFilterRoundVoice':
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('round', 'voice');
            break;
        case 'inputMessagesFilterRoundVideo':
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('round');
            break;
        case 'inputMessagesFilterMusic':
            neededContents['messageMediaDocument'] = true;
            neededDocTypes.push('audio');
            break;
        case 'inputMessagesFilterUrl':
            neededContents['url'] = true;
            break;
        case 'inputMessagesFilterChatPhotos':
            neededContents['avatar'] = true;
            break;
        case 'inputMessagesFilterPinned':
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
