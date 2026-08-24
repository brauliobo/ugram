var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createAutoDeleteMessagesController, createAutoDeleteOptionValues, getAutoDeleteOptionLabel, normalizeAutoDeletePeriod } from '@components/vueTabs/autoDeleteMessagesModel';
describe('autoDeleteMessagesModel', () => {
    it('normalizes a close custom period to the existing option', () => {
        expect(normalizeAutoDeletePeriod(2 * 24 * 60 * 60 + 10)).toBe(2 * 24 * 60 * 60);
    });
    it('inserts an unmatched custom period between the standard options', () => {
        const options = createAutoDeleteOptionValues(45 * 24 * 60 * 60);
        expect(options.map((option) => option.value)).toEqual([
            0,
            24 * 60 * 60,
            7 * 24 * 60 * 60,
            31 * 24 * 60 * 60,
            45 * 24 * 60 * 60
        ]);
        expect(options[options.length - 1].duration).toBeUndefined();
    });
    it('formats standard and arbitrary durations through the shared duration formatter', () => {
        const day = createAutoDeleteOptionValues(24 * 60 * 60)[1];
        const customOptions = createAutoDeleteOptionValues(45 * 24 * 60 * 60);
        const custom = customOptions[customOptions.length - 1];
        expect(getAutoDeleteOptionLabel({ value: 0 }, 'Never')).toBe('Never');
        expect(getAutoDeleteOptionLabel(day, 'Never').toLowerCase()).toContain('day');
        expect(getAutoDeleteOptionLabel(custom, 'Never').toLowerCase()).toContain('month');
    });
    it('saves only changed values and cleans up pending saves', () => __awaiter(void 0, void 0, void 0, function* () {
        const saved = [];
        const controller = createAutoDeleteMessagesController({
            initialPeriod: 0,
            saveDefaultPeriod: (period) => __awaiter(void 0, void 0, void 0, function* () {
                saved.push(period);
            })
        });
        expect(controller.hasChanges()).toBe(false);
        expect(yield controller.save()).toBe(false);
        controller.setPeriod(7 * 24 * 60 * 60);
        expect(controller.hasChanges()).toBe(true);
        expect(yield controller.save()).toBe(true);
        expect(saved).toEqual([7 * 24 * 60 * 60]);
        controller.dispose();
        controller.setPeriod(0);
        expect(yield controller.save()).toBe(false);
        expect(saved).toEqual([7 * 24 * 60 * 60]);
    }));
});
