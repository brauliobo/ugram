import { VERIFICATION_CODES_BOT_ID } from '@appManagers/constants';
export default function canReportBot(peerId, user) {
    return (user === null || user === void 0 ? void 0 : user._) === 'user' &&
        !!user.pFlags.bot &&
        !user.pFlags.support &&
        peerId !== VERIFICATION_CODES_BOT_ID;
}
