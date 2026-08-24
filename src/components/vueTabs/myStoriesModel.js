export function createMyStoriesController(payload) {
    const listeners = new Set();
    let disposed = false;
    let isReady = false;
    let storyCount = 0;
    let archiveCaption = payload.isArchive && !payload.chatId ? 'ProfileStoriesArchiveHint' : undefined;
    const getSnapshot = () => ({
        isArchive: !!payload.isArchive,
        chatId: payload.chatId,
        initialAlbumId: payload.initialAlbumId,
        showPlaceholder: !(payload.isArchive && !payload.chatId),
        placeholderVisible: !(payload.isArchive && !payload.chatId) && storyCount === 0,
        archiveCaption,
        storyCount,
        isReady
    });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        setReady() {
            isReady = true;
            emit();
        },
        setStoryCount(count) {
            storyCount = count;
            emit();
        },
        setArchiveCaption(caption) {
            archiveCaption = caption;
            emit();
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
