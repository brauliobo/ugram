import type {LangPackKey} from '@lib/langPack';
import Languages from '@lib/tinyld/languages';

export type LanguageOption = {
  code: string,
  name: string,
  nativeName: string
};

export type LanguageSource = readonly (readonly [string, string])[];

function normalizeSearchValue(value: string) {
  return value.trim().toLocaleLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '');
}

export function createLanguageOptions(
  translate: (key: LangPackKey) => string,
  source: LanguageSource = Languages
): LanguageOption[] {
  const seen = new Set<string>();

  return source.reduce<LanguageOption[]>((options, [code, nativeName]) => {
    if(seen.has(code)) {
      return options;
    }

    seen.add(code);
    options.push({
      code,
      name: translate(`Language.${code}` as LangPackKey) || nativeName,
      nativeName
    });
    return options;
  }, []);
}

export function filterLanguageOptions(options: readonly LanguageOption[], query: string) {
  const normalizedQuery = normalizeSearchValue(query);
  if(!normalizedQuery) {
    return options.slice();
  }

  return options.filter(({code, name, nativeName}) => [code, name, nativeName]
    .some((value) => normalizeSearchValue(value).includes(normalizedQuery)));
}

export function getDoNotTranslateLanguages(
  selected: readonly string[],
  fallbackLanguageCode: string
) {
  return selected.length ? [...selected] : [fallbackLanguageCode];
}

export function isLanguageCodeSelected(optionCode: string, selectedCode: string) {
  if(!selectedCode) {
    return false;
  }

  const normalizedOptionCode = optionCode.toLocaleLowerCase();
  const normalizedSelectedCode = selectedCode.toLocaleLowerCase();
  return normalizedOptionCode === normalizedSelectedCode ||
    normalizedOptionCode === normalizedSelectedCode.split('-', 1)[0];
}
