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
import { createNewChannelController, validateNewChannelFields } from '@components/vueTabs/newChannelModel';
describe('newChannelModel', () => {
    it('validates the required title and optional description limits', () => {
        expect(validateNewChannelFields('', '')).toEqual({
            titleValid: false,
            aboutValid: true,
            canSubmit: false
        });
        expect(validateNewChannelFields('  ', '')).toMatchObject({ titleValid: false, canSubmit: false });
        expect(validateNewChannelFields('Channel', 'a'.repeat(255))).toEqual({
            titleValid: true,
            aboutValid: true,
            canSubmit: true
        });
        expect(validateNewChannelFields('a'.repeat(129), '')).toMatchObject({ titleValid: false, canSubmit: false });
        expect(validateNewChannelFields('Channel', 'a'.repeat(256))).toMatchObject({ aboutValid: false, canSubmit: false });
    });
    it('creates the channel, uploads the chosen avatar, runs the callback, and navigates', () => __awaiter(void 0, void 0, void 0, function* () {
        const inputFile = { _: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: '' };
        const upload = {
            file: () => Promise.resolve(inputFile)
        };
        const createChannel = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return 42; }));
        const editPhoto = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const handleChannelsTooMuch = vi.fn((getPromise) => getPromise());
        const onCreate = vi.fn();
        const openChannel = vi.fn();
        const close = vi.fn();
        const controller = createNewChannelController({
            managers: { createChannel, editPhoto },
            handleChannelsTooMuch,
            openAfter: true,
            onCreate,
            close,
            openChannel
        });
        expect(yield controller.submit({ title: 'Announcements', about: 'Updates', uploadAvatar: upload })).toBe(true);
        yield vi.waitFor(() => expect(editPhoto).toHaveBeenCalledWith(42, inputFile));
        expect(handleChannelsTooMuch).toHaveBeenCalledOnce();
        expect(createChannel).toHaveBeenCalledWith({ title: 'Announcements', about: 'Updates', broadcast: true });
        expect(onCreate).toHaveBeenCalledWith(42);
        expect(openChannel).toHaveBeenCalledWith(42);
        expect(close).not.toHaveBeenCalled();
        expect(controller.isSubmitting()).toBe(false);
    }));
    it('does not create invalid submissions and prevents work after disposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const createChannel = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return 42; }));
        const controller = createNewChannelController({
            managers: { createChannel, editPhoto: vi.fn() },
            handleChannelsTooMuch: (getPromise) => getPromise(),
            openAfter: false,
            close: vi.fn(),
            openChannel: vi.fn()
        });
        expect(yield controller.submit({ title: '', about: '' })).toBe(false);
        expect(createChannel).not.toHaveBeenCalled();
        controller.dispose();
        expect(yield controller.submit({ title: 'Channel', about: '' })).toBe(false);
        expect(createChannel).not.toHaveBeenCalled();
    }));
});
