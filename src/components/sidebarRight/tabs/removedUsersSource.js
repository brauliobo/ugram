export const isRemovedParticipant = (participant) => {
    return (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantBanned' &&
        !!participant.pFlags.left;
};
