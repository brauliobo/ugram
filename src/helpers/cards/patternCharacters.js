import { fixBuggedNumbers } from '@helpers/string/buggedNumbers';
import replaceNonNumber from '@helpers/string/replaceNonNumber';
function makeOptionalCharacter(result, consumed) {
    return { type: 'optional', result, consumed };
}
function makeRequiredCharacter(result, consumed, partial) {
    return { type: 'required', result, consumed, partial };
}
function makeFormattingCharacter(result, consumed) {
    return { type: 'formatting', result, consumed };
}
function wrapCharacterRegExpFactory(regExp, optional) {
    return (str) => {
        const _regExp = new RegExp('^'.concat(regExp.source.replace(/^\^/, '')));
        const match = str.match(_regExp);
        const makeCharacter = optional ? makeOptionalCharacter : makeRequiredCharacter;
        if (match) {
            const result = match[0];
            return makeCharacter(result, match.index + result.length);
        }
        return makeCharacter('', str.length);
    };
}
function makeCapitalPatternCharacter(str) {
    const char = wrapCharacterRegExpFactory(/\w/)(str);
    return char.result ? makeRequiredCharacter(char.result.toUpperCase(), char.consumed) : char;
}
const makeMonthDigitPatternCharacter = wrapCharacterRegExpFactory(/1[0-2]|0?[1-9]|0/);
function digit(str) {
    return wrapCharacterRegExpFactory(/[0-9]/)(fixBuggedNumbers(str));
}
const patternCharacters = {
    digit,
    capitalCharacter: makeCapitalPatternCharacter,
    month: (str) => {
        const char = makeMonthDigitPatternCharacter(fixBuggedNumbers(str));
        const cleanedResult = replaceNonNumber(char.result);
        const isPartial = ['0', '1'].includes(char.result) && str.length === 1;
        if (isPartial || (char.result === '0' && str.length >= 2)) {
            return makeRequiredCharacter(char.result, str.length, true);
        }
        return makeRequiredCharacter(cleanedResult.length === 1 ? '0' + cleanedResult : cleanedResult, char.consumed);
    },
    formattingCharacter: (str) => {
        return (str1) => {
            const consumed = str === str1[0] ? 1 : 0;
            return makeFormattingCharacter(str, consumed);
        };
    },
    optionalPattern: (regExp) => {
        return (str) => {
            const char = wrapCharacterRegExpFactory(regExp, true)(str);
            return char.result ? char : makeOptionalCharacter('', 0);
        };
    }
};
export default patternCharacters;
