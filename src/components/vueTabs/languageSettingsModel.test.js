import { createLanguageOptions, createLanguageOptionsFromCatalog, filterLanguageOptions, getDoNotTranslateLanguages, isLanguageCodeSelected } from '@components/vueTabs/languageSettingsModel';
describe('languageSettingsModel', () => {
    it('builds a deduplicated locale list with translated and native names', () => {
        const options = createLanguageOptions((key) => key === 'Language.en' ? 'English' : key === 'Language.es' ? 'Spanish' : '', [['en', 'English'], ['es', 'Español'], ['en', 'Duplicate']]);
        expect(options).toEqual([
            { code: 'en', name: 'English', nativeName: 'English' },
            { code: 'es', name: 'Spanish', nativeName: 'Español' }
        ]);
    });
    it('searches by code, translated name, native name, and accents', () => {
        const options = [
            { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
            { code: 'de', name: 'German', nativeName: 'Deutsch' },
            { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文' }
        ];
        expect(filterLanguageOptions(options, 'port')).toEqual([options[0]]);
        expect(filterLanguageOptions(options, 'portugues')).toEqual([options[0]]);
        expect(filterLanguageOptions(options, 'zh-cn')).toEqual([options[2]]);
        expect(filterLanguageOptions(options, '  ')).toEqual(options);
    });
    it('maps the server catalog while preserving official metadata', () => {
        const options = createLanguageOptionsFromCatalog((key) => key, [
            {lang_code: 'pt-br', name: 'Portuguese (Brazil)', native_name: 'Português (Brasil)', pFlags: {rtl: false, official: true}},
            {lang_code: 'ar', name: 'Arabic', native_name: 'العربية', rtl: true},
            {lang_code: 'pt-br', name: 'Duplicate', native_name: 'Duplicate'}
        ]);
        expect(options).toEqual([
            {code: 'pt-br', name: 'Portuguese (Brazil)', nativeName: 'Português (Brasil)', rtl: false, official: true, beta: false, translationsUrl: undefined},
            {code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, official: false, beta: false, translationsUrl: undefined}
        ]);
    });
    it('uses the current locale when no translation exclusions were saved', () => {
        expect(getDoNotTranslateLanguages([], 'pt')).toEqual(['pt']);
        expect(getDoNotTranslateLanguages(['en', 'es'], 'pt')).toEqual(['en', 'es']);
    });
    it('matches regional language packs to their base locale option', () => {
        expect(isLanguageCodeSelected('pt', 'pt-BR')).toBe(true);
        expect(isLanguageCodeSelected('zh-CN', 'zh-TW')).toBe(false);
        expect(isLanguageCodeSelected('en', 'en')).toBe(true);
    });
});
