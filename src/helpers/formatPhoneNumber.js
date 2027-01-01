import I18n from '@lib/langPack';
import backend from '@backend';
const prefixes = new Map();
// country calling code (e.g. '7') -> a representative country/code, for grouping a
// number as a national number of a known country (see `defaultCountryCode` below).
const byCountryCode = new Map();
let maxPrefixLength = 0;
const setPrefix = (country, code, prefix = '') => {
    const dialCode = backend.model.auth.countryDialCode(code);
    prefix = dialCode + prefix;
    /* if(prefixes.has(prefix)) {
      console.error('asdasdasd', prefixes.get(prefix), country, code);
    } */
    maxPrefixLength = Math.max(maxPrefixLength, prefix.length);
    prefixes.set(prefix, { country, code });
    if (!byCountryCode.has(dialCode)) {
        byCountryCode.set(dialCode, { country, code });
    }
};
// Group the raw digits `str` according to `code`'s national patterns.
// When `national` is true, `str` is the significant (national) number alone and the
// country code is NOT prepended to the result; otherwise `str` is expected to start
// with the country code (the international form), which is kept in the output.
function applyPattern(code, str, national) {
    const dialCode = backend.model.auth.countryDialCode(code);
    const patterns = code.patterns || [];
    const searchForPattern = national ? str : str.slice(dialCode.length); // splice country code
    let pattern = '', mostMatchedPatternMatches = 0, mostMatchedPattern = '';
    for (let i = patterns.length - 1; i >= 0; --i) {
        pattern = patterns[i];
        const _pattern = pattern.replace(/ /g, '');
        let patternMatches = 0;
        for (let k = 0, length = Math.min(searchForPattern.length, _pattern.length); k < length; ++k) {
            if (searchForPattern[k] === _pattern[k]) {
                patternMatches += 1.01;
            }
            else if (_pattern[k] === 'X') {
                ++patternMatches;
            }
            else {
                patternMatches = 0;
                break;
            }
        }
        if (patternMatches > mostMatchedPatternMatches) {
            mostMatchedPatternMatches = patternMatches;
            mostMatchedPattern = pattern;
        }
    }
    pattern = mostMatchedPattern || pattern;
    pattern = pattern.replace(/\d/g, 'X');
    if (!national) {
        pattern = dialCode + ' ' + pattern;
    }
    // let pattern = country.pattern || country.phoneCode;
    pattern.split('').forEach((symbol, idx) => {
        if (symbol === ' ' && str[idx] !== ' ' && str.length > idx) {
            str = str.slice(0, idx) + ' ' + str.slice(idx);
        }
    });
    let leftPattern = pattern && pattern.length > str.length ? pattern.slice(str.length) : '';
    if (leftPattern) {
        leftPattern = leftPattern.replace(/X/g, '‒');
    }
    return { formatted: str, leftPattern };
}
export function formatPhoneNumber(originalStr, options) {
    originalStr = originalStr || '';
    if (!prefixes.size) {
        I18n.countriesList.forEach((country) => {
            backend.model.auth.countryCodes(country).forEach((code) => {
                if (code.prefixes) {
                    code.prefixes.forEach((prefix) => {
                        setPrefix(country, code, prefix);
                    });
                }
                else {
                    setPrefix(country, code);
                }
            });
        });
    }
    // return {formatted: originalStr, country: undefined as any, leftPattern: ''};
    const str = originalStr.replace(/\D/g, '');
    // The number does not carry an explicit '+' dialing prefix and the viewer's country
    // is known: unless the digits already begin with that country code, treat them as a
    // national number of the viewer's country rather than guessing a (possibly foreign)
    // country from the leading digits (bugs.telegram.org #30681).
    const defaultCountryCode = options === null || options === void 0 ? void 0 : options.defaultCountryCode;
    if (defaultCountryCode && !originalStr.trimStart().startsWith('+') && !str.startsWith(defaultCountryCode)) {
        const prefixCountry = byCountryCode.get(defaultCountryCode);
        if (prefixCountry) {
            const { formatted, leftPattern } = applyPattern(prefixCountry.code, str, true);
            return { formatted, country: prefixCountry.country, code: undefined, leftPattern };
        }
        return { formatted: str, country: undefined, code: undefined, leftPattern: '' };
    }
    const phoneCode = str.slice(0, maxPrefixLength);
    let prefixCountry;
    for (let i = phoneCode.length - 1; i >= 0; --i) { // lookup for country by prefix
        prefixCountry = prefixes.get(phoneCode.slice(0, i + 1));
        if (prefixCountry) {
            break;
        }
    }
    if (!prefixCountry) {
        return { formatted: str, country: undefined, code: undefined, leftPattern: '' };
    }
    const country = prefixCountry.country;
    const { formatted, leftPattern } = applyPattern(prefixCountry.code, str, false);
    return { formatted, country, code: prefixCountry.code, leftPattern };
}
