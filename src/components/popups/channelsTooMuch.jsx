
/**
 * expect chat migration
 */
export async function handleChannelsTooMuch(getPromise) {
        try {
            return await getPromise();
        }
        catch(err) {
            if(err.type === 'CHANNELS_TOO_MUCH') {
                await showChannelsTooMuchPopup();
                return handleChannelsTooMuch(getPromise);
            }
            throw err;
        }
}
export async function showChannelsTooMuchPopup() {
        const {showChannelsTooMuchPopup: showPopup} = await import('@components/popups/channelsTooMuchPopup');
        return showPopup();
}
