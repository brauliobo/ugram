/**
 * Prevent spamming an async click handler
 */
export function wrapAsyncClickHandler(handler) {
    let isPending = false;
    return async (...args) => {
        if (isPending)
            return;
        try {
            isPending = true;
            await handler(...args);
        }
        finally {
            isPending = false;
        }
    };
}
