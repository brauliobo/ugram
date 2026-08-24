/**
 * The sticker set (or custom emoji pack) a group offers to everyone chatting in it.
 * Only supergroups can have one, so anything else resolves to nothing.
 */
export default function getGroupStickerSet(chatFull, isEmoji) {
    const channelFull = chatFull;
    return (isEmoji ? channelFull === null || channelFull === void 0 ? void 0 : channelFull.emojiset : channelFull === null || channelFull === void 0 ? void 0 : channelFull.stickerset);
}
