/*
 * TdE2E emoji-verification commit-reveal protocol — port of CallVerification
 * + CallVerificationChain from tdlib/tde2e/td/e2e/Call.{cpp,h}.
 *
 * Spec: src/lib/calls/e2e/notes/call.md §4 + Encryption.md "Emoji Generation".
 *
 * Two-phase protocol that prevents block creators from biasing the emoji
 * hash via brute-force search:
 *   1. Commit: every participant publishes SHA256(nonce) signed.
 *   2. Reveal: once ALL commits collected, every participant publishes
 *      their nonce signed.
 *   3. End:   once ALL reveals collected and validated, emoji_hash is
 *      HMAC-SHA512(sorted_nonces, block_hash)[0:32].
 *
 * Sorting is by RAW BYTES (lexicographic), NOT by user_id — easy to get
 * wrong (notes/call.md gotcha #5).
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
import { bytesToHex, constantTimeEqual, hmacSha512, randomBytes, sha256 } from './crypto';
import { encodeGroupBroadcastNonceCommit, encodeGroupBroadcastNonceReveal } from './tlTypes';
import { TLWriter } from './tl';
export class VerificationChain {
    constructor(height, blockHash, me, mePrivate, participants, myNonce, myNonceHash) {
        this.height = height;
        this.blockHash = blockHash;
        this.me = me;
        this.mePrivate = mePrivate;
        this.participants = participants;
        this.phase = 'commit';
        // Participant → committed nonce_hash (incl. ourselves).
        this.commits = new Map();
        // Participant → revealed nonce.
        this.reveals = new Map();
        // Outbound queue: serialized GroupBroadcast(s) to send on the next pull.
        this.outbound = [];
        this.myNonce = myNonce;
        this.myNonceHash = myNonceHash;
    }
    // Start a fresh verification round on a new block. Generates our own nonce,
    // immediately commits + enqueues the outbound message.
    static start(height, blockHash, me, mePrivate, participants) {
        return __awaiter(this, void 0, void 0, function* () {
            if (blockHash.length !== 32)
                throw new Error('blockHash must be 32 bytes');
            if (!participants.some((p) => p.userId === me.userId)) {
                throw new Error('start: self not listed in participants');
            }
            const myNonce = randomBytes(32);
            const myNonceHash = yield sha256(myNonce);
            const chain = new VerificationChain(height, blockHash, me, mePrivate, participants, myNonce, myNonceHash);
            // Self-commit immediately + queue outbound for the wire.
            chain.commits.set(chain.keyForUser(me.userId), myNonceHash);
            chain.outbound.push(chain.signAndEncodeCommit());
            return chain;
        });
    }
    snapshot() {
        return {
            phase: this.phase,
            height: this.height,
            blockHash: new Uint8Array(this.blockHash),
            commitsSeen: this.commits.size,
            revealsSeen: this.reveals.size,
            emojiHash: this.emojiHash ? new Uint8Array(this.emojiHash) : undefined
        };
    }
    // Hand off any queued outbound broadcasts to the caller; clears the queue.
    pullOutbound() {
        const out = this.outbound;
        this.outbound = [];
        return out;
    }
    // Apply an incoming GroupBroadcast (commit or reveal) from a peer.
    // Returns true if the broadcast caused a phase transition.
    receive(b) {
        return __awaiter(this, void 0, void 0, function* () {
            const sender = this.findParticipant(b.userId);
            if (!sender) {
                // Unknown sender — silently drop per spec ("errors logged not propagated").
                return false;
            }
            if (b.chainHeight !== this.height)
                return false;
            if (!constantTimeEqual(b.chainHash, this.blockHash))
                return false;
            // Signature verify. The broadcast is signed over its own TL encoding with
            // the signature field replaced by 64 zero bytes — same trick as Block.
            const w = new TLWriter();
            if (b.kind === 'commit') {
                const stub = Object.assign(Object.assign({}, b), { signature: new Uint8Array(64) });
                encodeGroupBroadcastNonceCommit(w, stub);
            }
            else {
                const stub = Object.assign(Object.assign({}, b), { signature: new Uint8Array(64) });
                encodeGroupBroadcastNonceReveal(w, stub);
            }
            if (!sender.publicKey.verify(w.finish(), b.signature)) {
                return false; // bad signature
            }
            const senderKey = this.keyForUser(sender.userId);
            if (b.kind === 'commit') {
                if (this.phase !== 'commit')
                    return false;
                if (this.commits.has(senderKey))
                    return false; // duplicate
                this.commits.set(senderKey, new Uint8Array(b.nonceHash));
                // If all participants have committed, advance to reveal + enqueue our reveal.
                if (this.commits.size === this.participants.length) {
                    this.phase = 'reveal';
                    this.reveals.set(this.keyForUser(this.me.userId), this.myNonce);
                    this.outbound.push(this.signAndEncodeReveal());
                    return true;
                }
                return false;
            }
            // reveal
            if (this.phase !== 'reveal')
                return false;
            if (this.reveals.has(senderKey))
                return false;
            const expectedHash = this.commits.get(senderKey);
            if (!expectedHash)
                return false; // they reveal without ever committing
            const actualHash = yield sha256(b.nonce);
            if (!constantTimeEqual(expectedHash, actualHash))
                return false;
            this.reveals.set(senderKey, new Uint8Array(b.nonce));
            if (this.reveals.size === this.participants.length) {
                yield this.finalize();
                return true;
            }
            return false;
        });
    }
    // ===== Internal =====
    findParticipant(userId) {
        for (const p of this.participants)
            if (p.userId === userId)
                return p;
        return undefined;
    }
    keyForUser(userId) {
        return userId.toString();
    }
    signAndEncodeCommit() {
        const stub = {
            signature: new Uint8Array(64),
            userId: this.me.userId,
            chainHeight: this.height,
            chainHash: this.blockHash,
            nonceHash: this.myNonceHash
        };
        const toSignWriter = new TLWriter();
        encodeGroupBroadcastNonceCommit(toSignWriter, stub);
        const signature = this.mePrivate.sign(toSignWriter.finish());
        const signed = Object.assign(Object.assign({}, stub), { signature });
        const finalWriter = new TLWriter();
        encodeGroupBroadcastNonceCommit(finalWriter, signed);
        return finalWriter.finish();
    }
    signAndEncodeReveal() {
        const stub = {
            signature: new Uint8Array(64),
            userId: this.me.userId,
            chainHeight: this.height,
            chainHash: this.blockHash,
            nonce: this.myNonce
        };
        const toSignWriter = new TLWriter();
        encodeGroupBroadcastNonceReveal(toSignWriter, stub);
        const signature = this.mePrivate.sign(toSignWriter.finish());
        const signed = Object.assign(Object.assign({}, stub), { signature });
        const finalWriter = new TLWriter();
        encodeGroupBroadcastNonceReveal(finalWriter, signed);
        return finalWriter.finish();
    }
    finalize() {
        return __awaiter(this, void 0, void 0, function* () {
            // Concat nonces sorted by RAW BYTES (NOT user_id).
            const nonceList = Array.from(this.reveals.values()).map((n) => new Uint8Array(n));
            nonceList.sort((a, b) => compareBytes(a, b));
            let total = 0;
            for (const n of nonceList)
                total += n.length;
            const concat = new Uint8Array(total);
            let offset = 0;
            for (const n of nonceList) {
                concat.set(n, offset);
                offset += n.length;
            }
            const mac = yield hmacSha512(concat, this.blockHash);
            this.emojiHash = mac.subarray(0, 32);
            this.phase = 'end';
        });
    }
}
function compareBytes(a, b) {
    const cap = Math.min(a.length, b.length);
    for (let i = 0; i < cap; i++) {
        if (a[i] !== b[i])
            return a[i] - b[i];
    }
    return a.length - b.length;
}
// Convenience: format an emoji_hash into a stable hex string for UI / logs.
export function emojiHashToHex(hash) {
    return bytesToHex(hash);
}
