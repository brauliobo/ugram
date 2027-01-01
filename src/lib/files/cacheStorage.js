import Modes from '@config/modes';
import blobConstruct from '@helpers/blob/blobConstruct';
import deferredPromise from '@helpers/cancellablePromise';
import makeError from '@helpers/makeError';
import readBlobAsUint8Array from '@helpers/blob/readBlobAsUint8Array';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import MemoryWriter from '@lib/files/memoryWriter';
import {mediaStore, OUTBOX} from '@lib/files/mediaStore';
import {encryptedMediaStores, HTTPHeaderNames} from '@lib/constants';
export const CACHE_MISS = 'NO_ENTRY_FOUND';

const storageName = name => Modes.test && name !== OUTBOX ? name + '_test' : name;

export default class CacheStorageController {
  static enabled = true;

  static canUseCacheStorage() {
    return typeof indexedDB !== 'undefined';
  }

  constructor(name, account) {
    this.account = account;
    this.dbName  = storageName(name);
    this.isEncryptable = encryptedMediaStores.includes(name);
  }

  get useStorage() {
    return CacheStorageController.enabled;
  }

  static async transform(blob, encrypt) {
    const key = await EncryptionKeyStore.get();
    const bytes = await readBlobAsUint8Array(blob);
    const result = await cryptoMessagePort.invokeCryptoNew({
      method: encrypt ? 'aes-local-encrypt' : 'aes-local-decrypt',
      args: [encrypt ? {key, data: bytes} : {key, encryptedData: bytes}],
      transfer: [bytes.buffer]
    });
    return new Blob([result], {type: blob.type});
  }

  async waitToEnable() {
    while(CacheStorageController.disabledPromise) await CacheStorageController.disabledPromise;
    if(!this.useStorage) throw makeError('STORAGE_OFFLINE');
  }

  async request(action, entry, data) {
    await this.waitToEnable();
    return mediaStore({action, name: this.dbName, account: this.account, entry, data});
  }

  delete(entry) {
    return this.request('delete', entry);
  }

  async has(entry) {
    return !!await this.request('has', entry);
  }

  async get(entry) {
    const item = await this.request('get', entry);
    if(!item) return;
    const response = new Response(item.bytes, item);
    if(!this.isEncryptable || !await DeferredIsUsingPasscode.isUsingPasscode()) return response;
    return new Response(await CacheStorageController.transform(await response.blob(), false), item);
  }

  async save({entryName, response, size, contentType, kind, original, expected}) {
    await this.waitToEnable();
    const headers = new Headers(response.headers);
    headers.set(HTTPHeaderNames.cachedTime, Math.floor(Date.now() / 1000));
    headers.set(HTTPHeaderNames.contentLength, size ?? 0);
    if(contentType) headers.set(HTTPHeaderNames.contentType, contentType);
    const encrypt = this.isEncryptable && await DeferredIsUsingPasscode.isUsingPasscode();
    const body = encrypt ? await CacheStorageController.transform(await response.blob(), true) : response;
    const bytes = await body.arrayBuffer();
    if(CacheStorageController.disabledPromise || !this.useStorage) return;
    return mediaStore({action: 'put', name: this.dbName, account: this.account, entry: entryName, data: {
      original: !encrypt && (!expected || expected === bytes.byteLength) ? original : undefined,
      bytes, headers: Object.fromEntries(headers), status: response.status, statusText: response.statusText, kind
    }});
  }

  async getFile(fileName, method = 'blob') {
    const response = await this.get(fileName);
    if(!response) throw makeError(CACHE_MISS);
    return response[method]();
  }

  async saveFile(fileName, blob, metadata) {
    if(!(blob instanceof Blob)) blob = blobConstruct(blob);
    await this.save({entryName: fileName, response: new Response(blob), size: blob.size, ...metadata});
    return blob;
  }

  prepareWriting(fileName, fileSize, mimeType, metadata) {
    return {
      deferred: deferredPromise(),
      getWriter: () => new MemoryWriter(mimeType, fileSize, blob => this.saveFile(fileName, blob, metadata).catch(console.error))
    };
  }

  static toggleStorage(enabled) {
    this.enabled = enabled;
  }

  static deleteAllStorages() {
    return mediaStore({action: 'clear'});
  }

  static temporarilyToggle(enabled) {
    if(enabled) {
      this.disabledPromise?.resolve();
      this.disabledPromise = undefined;
    } else {
      this.disabledPromise ??= deferredPromise();
    }
  }

  static clearEncryptableStorages() {
    return this.clearStoragesByNames(encryptedMediaStores);
  }

  static clearStoragesByNames(names) {
    return mediaStore({action: 'clear', names: names.map(storageName)});
  }
}
