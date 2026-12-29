import {CODE_LANGUAGE_MAP_PART_A} from '@/codeLanguages/languageMapPartA';
import {CODE_LANGUAGE_MAP_PART_B} from '@/codeLanguages/languageMapPartB';

export const CodeLanguageMap = Object.assign(
  {},
  CODE_LANGUAGE_MAP_PART_A,
  CODE_LANGUAGE_MAP_PART_B
);

export const CodeLanguageAliases = {};
for(const language in CodeLanguageMap) {
  const aliases = CodeLanguageMap[language];
  aliases.unshift(language.toLowerCase());
  for(let i = 0, l = aliases.length; i < l; ++i) {
    CodeLanguageAliases[aliases[i]] = language;
  }
}
