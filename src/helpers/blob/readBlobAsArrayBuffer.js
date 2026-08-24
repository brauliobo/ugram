import readBlobAs from '@helpers/blob/readBlobAs';
export default function readBlobAsArrayBuffer(blob) {
    return readBlobAs(blob, 'readAsArrayBuffer');
}
