import readBlobAs from '@helpers/blob/readBlobAs';
export default function readBlobAsText(blob) {
    return readBlobAs(blob, 'readAsText');
}
