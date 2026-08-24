export default function bytesToDataURL(bytes, mimeType = 'image/jpeg') {
    return `data:${mimeType};base64,${btoa(String.fromCharCode(...bytes))}`;
}
