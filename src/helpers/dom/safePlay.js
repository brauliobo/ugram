import noop from '@helpers/noop';
export default function safePlay(media) {
    try {
        const promise = media.play();
        if (promise instanceof Promise) {
            promise.catch(noop);
        }
    }
    catch (e) {
        console.error(e);
    }
}
