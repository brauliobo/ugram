var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function makeSome(reactions) {
    return {
        _: 'chatReactionsSome',
        reactions: reactions.map((emoticon) => ({ _: 'reactionEmoji', emoticon }))
    };
}
function cloneReactions(reactions) {
    if (reactions._ === 'chatReactionsSome') {
        return makeSome(reactions.reactions.map((reaction) => reaction.emoticon));
    }
    if (reactions._ === 'chatReactionsAll') {
        return {
            _: 'chatReactionsAll',
            pFlags: reactions.pFlags ? Object.assign({}, reactions.pFlags) : undefined
        };
    }
    return { _: 'chatReactionsNone' };
}
function getEmoticons(reactions) {
    if (reactions._ !== 'chatReactionsSome')
        return new Set();
    return new Set(reactions.reactions.map((reaction) => reaction.emoticon));
}
function equalReactions(left, right) {
    if (left._ !== right._)
        return false;
    if (left._ !== 'chatReactionsSome' || right._ !== 'chatReactionsSome')
        return true;
    const leftEmoticons = getEmoticons(left);
    const rightEmoticons = getEmoticons(right);
    return leftEmoticons.size === rightEmoticons.size && [...leftEmoticons].every((emoticon) => rightEmoticons.has(emoticon));
}
export function createChatReactionsController(initial, availableReactions, isBroadcast, saveReactions) {
    let original = cloneReactions(initial);
    let current = cloneReactions(initial);
    let disposed = false;
    return {
        getState: () => current,
        getSelectedEmoticons: () => getEmoticons(current),
        setMode(mode) {
            if (disposed || isBroadcast)
                return;
            if (mode === 'chatReactionsAll') {
                current = { _: 'chatReactionsAll', pFlags: { allow_custom: true } };
            }
            else if (mode === 'chatReactionsNone') {
                current = { _: 'chatReactionsNone' };
            }
            else {
                const selected = getEmoticons(current);
                if (!selected.size)
                    selected.add('👍');
                current = makeSome([...selected]);
            }
        },
        setBroadcastEnabled(enabled) {
            if (disposed || !isBroadcast)
                return;
            if (!enabled) {
                current = { _: 'chatReactionsNone' };
            }
            else if (current._ !== 'chatReactionsSome') {
                current = makeSome(availableReactions.map(({ reaction }) => reaction));
            }
        },
        toggleEmoticon(emoticon, enabled) {
            if (disposed)
                return;
            const selected = getEmoticons(current);
            if (enabled)
                selected.add(emoticon);
            else
                selected.delete(emoticon);
            current = makeSome([...selected]);
        },
        hasChanges: () => !equalReactions(original, current),
        save() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed || !equalReactions(original, current)) {
                    if (disposed)
                        return false;
                    const next = current._ === 'chatReactionsSome' && !current.reactions.length ?
                        { _: 'chatReactionsNone' } :
                        cloneReactions(current);
                    yield saveReactions(next);
                    original = cloneReactions(next);
                    current = cloneReactions(next);
                    return true;
                }
                return false;
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
export function getInitialChatReactions(chatFull) {
    return chatFull._ === 'communityFull' ? { _: 'chatReactionsNone' } : chatFull.available_reactions || { _: 'chatReactionsNone' };
}
export function getReactionMode(reactions) {
    return reactions._;
}
