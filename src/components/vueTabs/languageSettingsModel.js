import Languages from '@lib/tinyld/languages';
import backend from '@backend';
function normalizeSearchValue(value) {
    return value.trim().toLocaleLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '');
}
export function createLanguageOptions(translate, source = Languages) {
    const seen = new Set();
    return source.reduce((options, [code, nativeName]) => {
        if (seen.has(code)) {
            return options;
        }
        seen.add(code);
        options.push({
            code,
            name: translate(`Language.${code}`) || nativeName,
            nativeName
        });
        return options;
    }, []);
}
export function createLanguageOptionsFromCatalog(translate, source = []) {
    const seen = new Set();
    return source.reduce((options, language) => {
        const code = language.lang_code;
        if (!code || seen.has(code)) {
            return options;
        }
        seen.add(code);
        const nativeName = language.native_name || code;
        const name = language.name || translate(`Language.${code}`) || nativeName;
        options.push({
            code,
            name,
            nativeName,
            rtl: !!(language.rtl || backend.model.auth.isLanguageRtl(language)),
            official: !!(language.official || backend.model.auth.isLanguageOfficial(language)),
            beta: !!(language.beta || backend.model.auth.isLanguageBeta(language)),
            translationsUrl: language.translations_url
        });
        return options;
    }, []);
}
export function filterLanguageOptions(options, query) {
    const normalizedQuery = normalizeSearchValue(query);
    if (!normalizedQuery) {
        return options.slice();
    }
    return options.filter(({ code, name, nativeName }) => [code, name, nativeName]
        .some((value) => normalizeSearchValue(value).includes(normalizedQuery)));
}
export function getDoNotTranslateLanguages(selected, fallbackLanguageCode) {
    return selected.length ? [...selected] : [fallbackLanguageCode];
}
export function isLanguageCodeSelected(optionCode, selectedCode) {
    if (!selectedCode) {
        return false;
    }
    const normalizedOptionCode = optionCode.toLocaleLowerCase();
    const normalizedSelectedCode = selectedCode.toLocaleLowerCase();
    return normalizedOptionCode === normalizedSelectedCode ||
        normalizedOptionCode === normalizedSelectedCode.split('-', 1)[0];
}
