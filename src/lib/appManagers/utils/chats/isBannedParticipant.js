export const isBannedParticipant = (participant) => { var _a; return (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantBanned' && ((_a = participant.pFlags) === null || _a === void 0 ? void 0 : _a.left); };
;
