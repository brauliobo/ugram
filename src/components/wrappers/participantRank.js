import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import backend from '@backend';
export default function wrapParticipantRank(rank) {
    if (typeof (rank) === 'object') {
        rank = backend.model.participant.rank(rank);
    }
    return typeof (rank) === 'number' ?
        i18n(!rank ? 'Chat.ChannelBadge' : (rank === 1 ? 'Chat.OwnerBadge' : 'ChatAdmin')) :
        wrapEmojiText(rank);
}
