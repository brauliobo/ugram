/*
 * TdE2E Trie — port of tdlib/tde2e/td/e2e/Trie.{cpp,h}, client read-only scope.
 *
 * The trie is a binary Patricia merkle trie indexed by 256-bit keys. The
 * client never mutates it (no `set()`); it receives PRUNED trees from the
 * server via `fetch_from_network`, verifies the root hash against the
 * blockchain state proof, then performs `get()` lookups.
 *
 * Two wire formats per node:
 *  - "for network": full tree (recursive) used when shipping pruned proofs.
 *  - "for hash":    each node hashes itself using its children's HASHES (not
 *                   their subtrees). This is what makes Pruned nodes work —
 *                   a Pruned stub with the right hash is indistinguishable
 *                   from the expanded subtree it stands in for.
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { sha256 } from './crypto';
import { BitString } from './bitString';
import { TLReader, TLWriter } from './tl';
export var TrieNodeType;
(function (TrieNodeType) {
    TrieNodeType[TrieNodeType["Empty"] = 0] = "Empty";
    TrieNodeType[TrieNodeType["Leaf"] = 1] = "Leaf";
    TrieNodeType[TrieNodeType["Inner"] = 2] = "Inner";
    TrieNodeType[TrieNodeType["Pruned"] = 3] = "Pruned";
})(TrieNodeType || (TrieNodeType = {}));
export class TrieNode {
    constructor(hash, data) {
        if (hash.length !== 32)
            throw new Error(`TrieNode: hash must be 32 bytes, got ${hash.length}`);
        this.hash = hash;
        this.data = data;
    }
    type() {
        return this.data.type;
    }
    // ===== Factories =====
    static empty() {
        return __awaiter(this, void 0, void 0, function* () {
            return new TrieNode(yield computeHash({ type: TrieNodeType.Empty }), { type: TrieNodeType.Empty });
        });
    }
    static leaf(keySuffix, value) {
        return __awaiter(this, void 0, void 0, function* () {
            const data = { type: TrieNodeType.Leaf, keySuffix, value };
            return new TrieNode(yield computeHash(data), data);
        });
    }
    static inner(prefix, left, right) {
        return __awaiter(this, void 0, void 0, function* () {
            const data = { type: TrieNodeType.Inner, prefix, left, right };
            return new TrieNode(yield computeHash(data), data);
        });
    }
    static pruned(hash) {
        return new TrieNode(new Uint8Array(hash), { type: TrieNodeType.Pruned });
    }
    // ===== Wire format (network) =====
    // Recursively deserialize a (possibly pruned) tree.
    static fetchFromNetwork(data) {
        return __awaiter(this, void 0, void 0, function* () {
            const reader = new TLReader(data);
            const node = yield parseNetwork(reader);
            if (!reader.eof()) {
                throw new Error(`TrieNode.fetchFromNetwork: trailing bytes (${reader.remaining()})`);
            }
            return node;
        });
    }
    storeNetwork(writer) {
        writer.int32(this.data.type);
        if (this.data.type === TrieNodeType.Leaf) {
            this.data.keySuffix.store(writer);
            writer.bytes(this.data.value);
        }
        else if (this.data.type === TrieNodeType.Inner) {
            this.data.prefix.store(writer);
            this.data.left.storeNetwork(writer);
            this.data.right.storeNetwork(writer);
        }
        else if (this.data.type === TrieNodeType.Pruned) {
            writer.raw(this.hash);
        }
        // Empty: type byte only
    }
    serializeForNetwork() {
        const writer = new TLWriter();
        this.storeNetwork(writer);
        return writer.finish();
    }
}
function parseNetwork(reader) {
    return __awaiter(this, void 0, void 0, function* () {
        const type = reader.int32();
        if (type === TrieNodeType.Empty) {
            return TrieNode.empty();
        }
        if (type === TrieNodeType.Leaf) {
            const keySuffix = BitString.parse(reader);
            const value = reader.bytes();
            // Copy: bytes() returns a subarray view of the reader buffer.
            return TrieNode.leaf(keySuffix, new Uint8Array(value));
        }
        if (type === TrieNodeType.Inner) {
            const prefix = BitString.parse(reader);
            const left = yield parseNetwork(reader);
            const right = yield parseNetwork(reader);
            return TrieNode.inner(prefix, left, right);
        }
        if (type === TrieNodeType.Pruned) {
            return TrieNode.pruned(reader.int256());
        }
        throw new Error(`TrieNode.fetchFromNetwork: unknown type ${type}`);
    });
}
// "Hash" serialization — inner nodes substitute children for their hashes.
// SHA-256 of this byte sequence == node.hash.
function computeHash(data) {
    return __awaiter(this, void 0, void 0, function* () {
        const writer = new TLWriter();
        writer.int32(data.type);
        if (data.type === TrieNodeType.Leaf) {
            data.keySuffix.store(writer);
            writer.bytes(data.value);
        }
        else if (data.type === TrieNodeType.Inner) {
            data.prefix.store(writer);
            writer.raw(data.left.hash);
            writer.raw(data.right.hash);
        }
        else if (data.type === TrieNodeType.Pruned) {
            // Should never happen — Pruned nodes copy their hash verbatim from the
            // wire and never recompute via this path.
            throw new Error('computeHash: Pruned node has no canonical hash input');
        }
        // Empty hashes just the type bytes.
        return sha256(writer.finish());
    });
}
// ===== Lookup =====
//
// Returns the leaf value for `key`, or `undefined` if not present.
// Throws if the lookup hits a Pruned node (client can't expand them — server
// should have included the path in the proof).
export function get(node, key) {
    const d = node.data;
    if (d.type === TrieNodeType.Pruned) {
        throw new Error('get: encountered pruned node — proof does not cover this key');
    }
    if (d.type === TrieNodeType.Empty)
        return undefined;
    if (d.type === TrieNodeType.Leaf) {
        return d.keySuffix.equals(key) ? d.value : undefined;
    }
    // Inner: the prefix must equal the first prefix.bitLength() bits of key,
    // then the next bit selects left (0) / right (1).
    const prefixLen = d.prefix.bitLength();
    if (key.bitLength() < prefixLen)
        return undefined;
    if (!d.prefix.equals(key.substr(0, prefixLen)))
        return undefined;
    if (key.bitLength() === prefixLen)
        return undefined;
    const branch = key.getBit(prefixLen);
    const next = branch === 0 ? d.left : d.right;
    return get(next, key.substr(prefixLen + 1));
}
// Convenience wrapper for byte-array keys (treated as 256-bit big-endian).
export function getByKeyBytes(node, key) {
    return get(node, BitString.fromBytes(key));
}
