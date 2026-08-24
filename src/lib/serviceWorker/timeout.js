export default function timeout(delay) {
    return new Promise(((resolve) => {
        setTimeout(() => {
            resolve(new Response('', {
                status: 408,
                statusText: 'Request timed out.'
            }));
        }, delay);
    }));
}
