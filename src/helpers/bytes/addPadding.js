import randomize from '@helpers/array/randomize';
import bufferConcats from '@helpers/bytes/bufferConcats';
export default function addPadding(bytes, blockSize = 16, zeroes, blockSizeAsTotalLength = false, prepend = false) {
    const len = bytes.byteLength || bytes.length;
    const needPadding = blockSizeAsTotalLength ? blockSize - len : blockSize - (len % blockSize);
    if (needPadding > 0 && needPadding < blockSize) {
        // //console.log('addPadding()', len, blockSize, needPadding);
        const padding = new Uint8Array(needPadding);
        if (zeroes) {
            for (let i = 0; i < needPadding; ++i) {
                padding[i] = 0;
            }
        }
        else {
            randomize(padding);
        }
        if (bytes instanceof ArrayBuffer) {
            return (prepend ? bufferConcats(padding, bytes) : bufferConcats(bytes, padding)).buffer;
        }
        else if (bytes instanceof Uint8Array) {
            return (prepend ? bufferConcats(padding, bytes) : bufferConcats(bytes, padding));
        }
        else {
            // @ts-ignore
            return (prepend ? [...padding].concat(bytes) : bytes.concat([...padding]));
        }
    }
    return bytes;
}
