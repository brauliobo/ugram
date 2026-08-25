export default async function mergeEphemeralHistoryForRender(history, shouldLoad, load) {
    if (!shouldLoad) {
        return [];
    }
    const messages = await load();
    history.push(...messages);
    return messages;
}
