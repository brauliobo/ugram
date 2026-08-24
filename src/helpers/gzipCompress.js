import { gzipSync } from 'fflate';
export default function gzipCompress(bytes) {
    return gzipSync(bytes);
}
