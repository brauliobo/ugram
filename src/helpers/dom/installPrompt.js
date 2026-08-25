let callback;
export default function cacheInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (deferredPrompt) => {
        callback = async () => {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            const installed = outcome === 'accepted';
            if (installed) {
                callback = undefined;
            }
        };
    });
}
export function getInstallPrompt() {
    return callback;
}
