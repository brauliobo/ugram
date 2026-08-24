export default function hasBotAdminRights(rights) {
    return !!rights && Object.keys(rights.pFlags).length > 0;
}
