var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
const peers = {};
vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        getPeer: (peerId) => peers[peerId]
    }
}));
const BOT_ID = 100;
const USER_ID = 101;
const CHANNEL_ID = 200;
const MONOFORUM_ID = 201;
const GROUP_ID = 202;
describe('stars spend purpose peer', () => {
    let getStarsSpendPurposePeerId;
    beforeAll(() => __awaiter(void 0, void 0, void 0, function* () {
        getStarsSpendPurposePeerId = (yield import('@helpers/getStarsSpendPurposePeerId')).default;
        peers[BOT_ID.toPeerId(false)] = { _: 'user', id: BOT_ID, pFlags: { bot: true } };
        peers[USER_ID.toPeerId(false)] = { _: 'user', id: USER_ID, pFlags: {} };
        peers[CHANNEL_ID.toPeerId(true)] = { _: 'channel', id: CHANNEL_ID, pFlags: { broadcast: true } };
        peers[MONOFORUM_ID.toPeerId(true)] = {
            _: 'channel',
            id: MONOFORUM_ID,
            pFlags: { monoforum: true },
            linked_monoforum_id: CHANNEL_ID
        };
        peers[GROUP_ID.toPeerId(true)] = { _: 'chat', id: GROUP_ID, pFlags: {} };
    }));
    test('bots and channels are a spend purpose', () => {
        expect(getStarsSpendPurposePeerId(BOT_ID.toPeerId(false))).toBe(BOT_ID.toPeerId(false));
        expect(getStarsSpendPurposePeerId(CHANNEL_ID.toPeerId(true))).toBe(CHANNEL_ID.toPeerId(true));
    });
    test('monoforum resolves to its broadcast', () => {
        expect(getStarsSpendPurposePeerId(MONOFORUM_ID.toPeerId(true))).toBe(CHANNEL_ID.toPeerId(true));
    });
    test('regular users, basic groups and unknown peers are not a spend purpose', () => {
        expect(getStarsSpendPurposePeerId(USER_ID.toPeerId(false))).toBeUndefined();
        expect(getStarsSpendPurposePeerId(GROUP_ID.toPeerId(true))).toBeUndefined();
        expect(getStarsSpendPurposePeerId(999..toPeerId(false))).toBeUndefined();
        expect(getStarsSpendPurposePeerId(undefined)).toBeUndefined();
    });
});
