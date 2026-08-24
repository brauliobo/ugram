export default function textToSvgURL(text) {
    const blob = new Blob([text], { type: 'image/svg+xml;charset=utf-8' });
    // * because iOS Safari doesn't want to eat objectURL
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            resolve(e.target.result);
        };
        reader.readAsDataURL(blob);
    });
    // return URL.createObjectURL(blob);
}
