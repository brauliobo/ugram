var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createTestClient } from './harness';
const ENABLED = process.env.TG_BURST === '1';
describe.skipIf(!ENABLED)('burst send B -> A', () => {
    it('sends a burst of messages from B to A', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const seed = JSON.parse(readFileSync(process.env.TG_API_SEED_B || './tmp/seed-b.json', 'utf8'));
        const client = yield createTestClient({ seed, accountNumber: 1, testDc: false });
        try {
            yield client.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] });
            const resolved = yield client.apiManager.invokeApi('contacts.resolveUsername', { username: process.env.TG_TARGET_USERNAME || 'somewhatusername' });
            const user = resolved.users[0];
            console.log('resolved target', user.id, user.username);
            const peer = { _: 'inputPeerUser', user_id: user.id, access_hash: user.access_hash };
            const count = +(process.env.TG_BURST_COUNT || 25);
            for (let i = 0; i < count; ++i) {
                yield client.apiManager.invokeApi('messages.sendMessage', {
                    peer,
                    message: `burst ${i + 1}/${count} ${new Date().toISOString()}`,
                    random_id: String(Date.now()) + String(Math.floor(Math.random() * 1e6))
                });
                yield new Promise((r) => setTimeout(r, 120));
            }
            console.log('sent', count, 'messages');
            expect(true).toBe(true);
        }
        finally {
            yield ((_a = client.dispose) === null || _a === void 0 ? void 0 : _a.call(client));
        }
    }), 120000);
});
