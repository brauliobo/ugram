import { FontFamilyName } from '@config/font';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import { TGICO_CLASS } from '@helpers/tgico';
const texts = ['b', 'б'];
const cache = {};
const fonts = {
    text: FontFamilyName,
    icons: TGICO_CLASS,
    monospace: 'Roboto Mono'
};
export default function loadFonts(types = {
    text: texts,
    icons: undefined,
    monospace: texts
}) {
    if (!('fonts' in document)) {
        return Promise.resolve();
    }
    const promises = [];
    for (const type in types) {
        let _texts = types[type];
        if (_texts === 'all') {
            _texts = texts;
        }
        const font = fonts[type];
        const weights = type === 'icons' ? [500] : [400, 500];
        for (const weight of weights) {
            const _promises = (_texts || [undefined]).map((text) => {
                var _a, _b;
                var _c, _d;
                const key = [weight, '1rem', font].join(' ');
                const promise = (_b = (_c = ((_a = cache[key]) !== null && _a !== void 0 ? _a : (cache[key] = {})))[_d = text || '']) !== null && _b !== void 0 ? _b : (_c[_d] = document.fonts.load(key, text));
                return promise;
            });
            promises.push(..._promises);
        }
    }
    return Promise.race([
        Promise.all(promises).catch(noop),
        pause(1000)
    ]);
}
