import bytesCmp from '@helpers/bytes/bytesCmp';
import withTimeout from '@helpers/schedulers/withTimeout';
import {NETWORKER_DELAYS} from '@lib/mtproto/networker/constants';

const BLOCK = 128 * 1024;

export default class CdnDownload {
  hashes = new Map();
  pending = new Map();

  constructor(files, redirect, origin) {
    const {encryption_key: key, encryption_iv: iv, file_token: token, dc_id: dcId} = redirect;
    if(key.length !== 32 || iv.length !== 16 || !token.length) throw new Error('Invalid CDN redirect');
    this.files = files;
    this.origin = {...origin, fileToken: token};
    this.cdn = {fileToken: token, dcId, floodMaxTimeout: origin.floodMaxTimeout};
    this.iv = iv;
    this.key = crypto.subtle.importKey('raw', key, 'AES-CTR', false, ['decrypt']);
    this.addHashes(redirect.file_hashes);
  }

  addHashes(hashes) {
    for(const entry of hashes) this.hashes.set(Number(entry.offset), entry);
  }

  async readBlock(offset) {
    const request = {...this.cdn, offset, limit: BLOCK};
    let response = await this.files.getCdnFile(request);
    if(response._ === 'upload.cdnFileReuploadNeeded') {
      this.addHashes(await this.files.reuploadCdnFile({...this.origin, requestToken: response.request_token}));
      response = await this.files.getCdnFile(request);
    }
    if(response._ !== 'upload.cdnFile') throw new Error('CDN re-upload failed');
    const {size} = this.origin;
    if(size && response.bytes.length !== Math.min(BLOCK, size - offset)) throw new Error('Invalid CDN range');
    if(!this.hashes.has(offset)) {
      const query = {...this.origin, offset};
      const hashes = response.bytes.length < BLOCK ?
        await this.files.getFileHashes(query) : await this.files.getCdnFileHashes(query);
      this.addHashes(hashes);
      if(!response.bytes.length && !hashes.length) return response.bytes;
    }
    const expected = this.hashes.get(offset);
    if(!expected || expected.limit !== response.bytes.length || expected.limit > BLOCK) {
      throw new Error('Unverified CDN range');
    }
    const counter = this.iv.slice();
    new DataView(counter.buffer).setUint32(12, offset / 16);
    const data = await crypto.subtle.decrypt({name: 'AES-CTR', counter, length: 32}, await this.key, response.bytes);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    if(!bytesCmp(digest, expected.hash)) throw new Error('CDN file hash mismatch');
    return new Uint8Array(data);
  }

  async read(offset, limit, checkCancel) {
    if(this.origin.size) limit = Math.min(limit, Math.max(0, this.origin.size - offset));
    const bytes = new Uint8Array(limit);
    let length = 0;
    while(length < limit) {
      checkCancel?.();
      const start = offset + length;
      const base = start - start % BLOCK;
      if(!this.pending.has(base)) {
        const request = withTimeout(this.readBlock(base), NETWORKER_DELAYS.file.connectionTimeout);
        this.pending.set(base, request.finally(() => this.pending.delete(base)));
      }
      const block = await this.pending.get(base);
      if(!block) throw new Error('CDN block timed out');
      const part = block.subarray(start - base, start - base + limit - length);
      bytes.set(part, length);
      length += part.length;
      if(block.length < BLOCK) break;
    }
    return {_: 'upload.file', bytes: bytes.subarray(0, length)};
  }
}
