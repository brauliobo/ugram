export default function loadScript(url) {
    const script = document.createElement('script');
    const promise = new Promise((resolve) => {
        script.onload = script.onerror = () => {
            resolve(script);
        };
    });
    script.src = url;
    document.body.appendChild(script);
    return promise;
}
