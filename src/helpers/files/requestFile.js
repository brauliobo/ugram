export default function requestFile(accept) {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none';
    if (accept) {
        input.accept = accept;
    }
    document.body.append(input);
    const promise = new Promise((resolve, reject) => {
        input.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) {
                reject('NO_FILE_SELECTED');
                return;
            }
            resolve(file);
        }, { once: true });
    }).finally(() => {
        input.remove();
    });
    input.click();
    return promise;
}
