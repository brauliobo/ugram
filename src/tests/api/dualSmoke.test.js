var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createDualClients, loadSeed } from './dualHarness';
const ENABLED = process.env.TG_API_E2E === '1';
const seedAPath = process.env.TG_API_SEED || './tmp/seed.json';
const seedBPath = process.env.TG_API_SEED_B || './tmp/seed-b.json';
const describeOrSkip = ENABLED ? describe : describe.skip;
describeOrSkip('dual-client smoke', () => {
    test('two clients in one process can each fetch self', () => __awaiter(void 0, void 0, void 0, function* () {
        const seedA = loadSeed(seedAPath);
        const seedB = loadSeed(seedBPath);
        const dual = yield createDualClients({
            seedA,
            seedB,
            testDc: process.env.TG_API_PROD_DC !== '1'
        });
        try {
            const [resA, resB] = yield Promise.all([
                dual.A.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }),
                dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] })
            ]);
            const a = resA[0];
            const b = resB[0];
            console.log('A says it is:', {
                id: a === null || a === void 0 ? void 0 : a.id,
                username: a === null || a === void 0 ? void 0 : a.username,
                first_name: a === null || a === void 0 ? void 0 : a.first_name,
                access_hash_present: !!(a === null || a === void 0 ? void 0 : a.access_hash)
            });
            console.log('B says it is:', {
                id: b === null || b === void 0 ? void 0 : b.id,
                username: b === null || b === void 0 ? void 0 : b.username,
                first_name: b === null || b === void 0 ? void 0 : b.first_name,
                access_hash_present: !!(b === null || b === void 0 ? void 0 : b.access_hash)
            });
            expect(a === null || a === void 0 ? void 0 : a.id).toBe(seedA.userId);
            expect(b === null || b === void 0 ? void 0 : b.id).toBe(seedB.userId);
            expect(a === null || a === void 0 ? void 0 : a.id).not.toBe(b === null || b === void 0 ? void 0 : b.id);
        }
        finally {
            dual.dispose();
        }
    }), 60000);
});
