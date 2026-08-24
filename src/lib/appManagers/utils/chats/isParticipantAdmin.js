export const participantCreatorPredicates = new Set([
    'channelParticipantCreator',
    'chatParticipantCreator'
]);
export const participantAdminPredicates = new Set([
    ...Array.from(participantCreatorPredicates),
    'channelParticipantAdmin',
    'chatParticipantAdmin'
]);
export const isParticipantCreator = (participant) => participantCreatorPredicates.has(participant === null || participant === void 0 ? void 0 : participant._);
export const isParticipantAdmin = (participant) => participantAdminPredicates.has(participant === null || participant === void 0 ? void 0 : participant._);
