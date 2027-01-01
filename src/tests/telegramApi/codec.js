import gzipUncompress from '@helpers/gzipUncompress';
import {API, constructorOf, definition, parseParam} from './schema';

export const VECTOR_ID = 0x1cb5c415;
export const GZIP_ID = 0x3072cfa1;
export const CONTAINER_ID = 0x73f1f8dc;
const TRUE_ID = 0x997275b5;
const FALSE_ID = 0xbc799737;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});

export class SchemaError extends Error {
  constructor(path, problem) {
    super(`Telegram schema mismatch at ${path}: ${problem}`);
    this.path = path;
  }
}

const describe = (value) => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof(value);
const toBytes = (value) => value instanceof Uint8Array ? value : Uint8Array.from(value);

export class Reader {
  constructor(bytes) {
    this.bytes = new Uint8Array(bytes);
    this.view = new DataView(this.bytes.buffer);
    this.offset = 0;
  }

  get done() {
    return this.offset === this.bytes.length;
  }

  take(length, path) {
    if(this.offset + length > this.bytes.length) {
      throw new SchemaError(path, 'data ends early');
    }
    this.offset += length;
    return this.offset - length;
  }

  int(path) {
    return this.view.getInt32(this.take(4, path), true);
  }

  uint(path) {
    return this.view.getUint32(this.take(4, path), true);
  }

  long(path) {
    const value = this.view.getBigInt64(this.take(8, path), true);
    return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  }

  raw(length, path) {
    const start = this.take(length, path);
    return this.bytes.slice(start, start + length);
  }

  buffer(path) {
    let length = this.bytes[this.take(1, path)];
    let header = 1;
    if(length === 254) {
      const [a, b, c] = this.raw(3, path);
      length = a | (b << 8) | (c << 16);
      header = 4;
    }
    const value = this.raw(length, path);
    this.take((4 - (header + length) % 4) % 4, path);
    return value;
  }

  value(type, path) {
    switch(type) {
      case '#': return this.uint(path);
      case 'int': return this.int(path);
      case 'long': return this.long(path);
      case 'int128': return this.raw(16, path);
      case 'int256': return this.raw(32, path);
      case 'double': return this.view.getFloat64(this.take(8, path), true);
      case 'string': return decoder.decode(this.buffer(path));
      case 'bytes': return this.buffer(path);
      case '!X': return this.call(path);
      case 'Bool': {
        const id = this.uint(path);
        if(id !== TRUE_ID && id !== FALSE_ID) {
          throw new SchemaError(path, `expected Bool, got constructor ${id.toString(16)}`);
        }
        return id === TRUE_ID;
      }
    }
    const vector = /^([Vv])ector<(.+)>$/.exec(type);
    if(vector) {
      if(vector[1] === 'V' && this.uint(path) !== VECTOR_ID) {
        throw new SchemaError(path, `expected ${type}`);
      }
      return Array.from({length: this.int(path)}, (_, i) => this.value(vector[2], `${path}[${i}]`));
    }
    return this.object(type, path);
  }

  object(type, path) {
    const id = this.uint(path);
    if(id === GZIP_ID) {
      return new Reader(gzipUncompress(this.buffer(path))).value(type, path);
    }
    if(id === VECTOR_ID) {
      return Array.from({length: this.int(path)}, (_, i) => this.object('Object', `${path}[${i}]`));
    }
    const def = definition(id);
    if(!def?.predicate) {
      throw new SchemaError(path, `unknown constructor ${id.toString(16)} for ${type}`);
    }
    if(type !== 'Object' && def.type !== type) {
      throw new SchemaError(path, `constructor ${def.predicate} is a ${def.type}, expected ${type}`);
    }
    return this.body(def, {_: def.predicate}, path);
  }

  call(path) {
    const id = this.uint(path);
    if(id === GZIP_ID) {
      return new Reader(gzipUncompress(this.buffer(path))).call(path);
    }
    const def = definition(id);
    if(!def?.method) {
      throw new SchemaError(path, `unknown method ${id.toString(16)}`);
    }
    return {method: def.method, resultType: def.type, params: this.body(def, {}, def.method)};
  }

  body(def, result, path) {
    const flags = {};
    for(const param of def.params) {
      const {name, type, flags: word, bit} = parseParam(param);
      if(word && !(flags[word] & bit)) {
        continue;
      }
      if(type === '#') {
        flags[name] = this.uint(`${path}.${name}`);
      } else if(type === 'true') {
        (result.pFlags ||= {})[name] = true;
      } else {
        result[name] = this.value(type, `${path}.${name}`);
      }
    }
    return result;
  }
}

export class Writer {
  constructor() {
    this.bytes = new Uint8Array(1024);
    this.view = new DataView(this.bytes.buffer);
    this.offset = 0;
  }

  get result() {
    return this.bytes.slice(0, this.offset);
  }

  reserve(length) {
    if(this.offset + length > this.bytes.length) {
      const bytes = new Uint8Array(Math.max(this.bytes.length * 2, this.offset + length));
      bytes.set(this.bytes);
      this.bytes = bytes;
      this.view = new DataView(bytes.buffer);
    }
    this.offset += length;
    return this.offset - length;
  }

  uint(value) {
    const offset = this.reserve(4);
    this.view.setUint32(offset, value >>> 0, true);
    return offset;
  }

  long(value) {
    const offset = this.reserve(8);
    this.view.setBigInt64(offset, BigInt.asIntN(64, BigInt(value)), true);
  }

  raw(value) {
    const offset = this.reserve(value.length);
    this.bytes.set(value, offset);
  }

  buffer(value) {
    const {length} = value;
    const header = length < 254 ? [length] : [254, length & 255, (length >> 8) & 255, (length >> 16) & 255];
    this.raw(header);
    this.raw(value);
    this.raw(new Uint8Array((4 - (header.length + length) % 4) % 4));
  }

  value(type, value, path) {
    const expect = (ok, kind) => {
      if(!ok) throw new SchemaError(path, `expected ${kind}, got ${describe(value)} ${String(value)}`);
    };
    switch(type) {
      case '#':
      case 'int':
        expect(Number.isInteger(value) && value >= -0x80000000 && value <= 0xffffffff, 'int');
        return void this.uint(value);
      case 'long':
        expect(['number', 'string', 'bigint'].includes(typeof(value)), 'long');
        return this.long(value);
      case 'int128':
      case 'int256':
        expect(value?.length === +type.slice(3) / 8, type);
        return this.raw(toBytes(value));
      case 'double': {
        expect(Number.isFinite(value), 'double');
        const offset = this.reserve(8);
        return void this.view.setFloat64(offset, value, true);
      }
      case 'string':
        expect(typeof(value) === 'string', 'string');
        return this.buffer(encoder.encode(value));
      case 'bytes':
        expect(value instanceof Uint8Array || Array.isArray(value), 'bytes');
        return this.buffer(toBytes(value));
      case 'Bool':
        expect(typeof(value) === 'boolean', 'Bool');
        return void this.uint(value ? TRUE_ID : FALSE_ID);
    }
    const vector = /^([Vv])ector<(.+)>$/.exec(type);
    if(vector) {
      expect(Array.isArray(value), type);
      vector[1] === 'V' && this.uint(VECTOR_ID);
      this.uint(value.length);
      value.forEach((item, i) => this.value(vector[2], item, `${path}[${i}]`));
      return;
    }
    this.object(type, value, path);
  }

  object(type, value, path) {
    const def = constructorOf(value?._);
    if(!def) {
      throw new SchemaError(path, `unknown constructor "${value?._}" for ${type}`);
    }
    if(type !== 'Object' && def.type !== type) {
      throw new SchemaError(path, `constructor ${def.predicate} is a ${def.type}, expected ${type}`);
    }
    this.uint(def.id);
    this.body(def, value, `${path}:${def.predicate}`);
  }

  body(def, value, path) {
    const params = def.params.map(parseParam);
    const pFlags = value.pFlags || {};
    const unknown = Object.keys(value).find((key) => key !== '_' && key !== 'pFlags' &&
      !params.some((param) => param.name === key && param.type !== 'true'));
    const unknownFlag = Object.keys(pFlags).find((key) => !params.some((param) => param.name === key && param.type === 'true'));
    if(unknown || unknownFlag) {
      throw new SchemaError(`${path}.${unknown || 'pFlags.' + unknownFlag}`, 'field is not in the schema');
    }

    const words = {};
    for(const {name, type, flags, bit} of params) {
      const field = `${path}.${name}`;
      if(type === '#') {
        words[name] = {offset: this.uint(0), value: 0};
        continue;
      }
      if(flags) {
        if(type === 'true' ? !pFlags[name] : value[name] === undefined) {
          continue;
        }
        words[flags].value |= bit;
      }
      if(type === 'true') {
        continue;
      }
      if(value[name] === undefined || value[name] === null) {
        throw new SchemaError(field, `missing required field (${type})`);
      }
      this.value(type, value[name], field);
    }
    const absent = params.find(({name, type, flags, bit}) => {
      return flags && type !== 'true' && words[flags].value & bit && value[name] === undefined;
    });
    if(absent) {
      throw new SchemaError(`${path}.${absent.name}`, 'shares its flag with a field that is present');
    }
    for(const word of Object.values(words)) {
      this.view.setUint32(word.offset, word.value >>> 0, true);
    }
  }
}

export function encode(type, value, path = type) {
  const writer = new Writer();
  writer.value(type, value, path);
  return writer.result;
}

export function decodeMessage(bytes) {
  const reader = new Reader(bytes);
  const call = reader.call('request');
  if(!reader.done) {
    throw new SchemaError(call.method, `${reader.bytes.length - reader.offset} trailing bytes`);
  }
  return call;
}

export function assertRequiredParams(method, params) {
  const def = API.methods.get(method);
  if(!def) {
    throw new SchemaError(method, 'unknown method');
  }
  for(const {name, type, flags} of def.params.map(parseParam)) {
    // An omitted `hash` goes out as 0, which the API defines as "nothing cached yet".
    if(name !== 'hash' && !flags && type !== '#' && (params[name] === undefined || params[name] === null)) {
      throw new SchemaError(`${method}.${name}`, `missing required field (${type})`);
    }
  }
}
