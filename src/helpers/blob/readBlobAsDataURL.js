import readBlobAs from '@helpers/blob/readBlobAs';
export default function readBlobAsDataURL(blob) {
    return readBlobAs(blob, 'readAsDataURL');
}
