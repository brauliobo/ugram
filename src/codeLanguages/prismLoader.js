import callbackify from '@helpers/callbackify';
import {CodeLanguageAliases, CodeLanguageMap} from '@/codeLanguages/languageMap';

let prism;

function importPrismLanguage(language) {
  const lowerCase = language.toLowerCase();
  const aliases = CodeLanguageMap[CodeLanguageAliases[lowerCase]] || [];
  for(const alias of aliases) {
    if(prism.languages[alias]) {
      return {language: alias, prism};
    }
  }
  console.error('No prism language ' + lowerCase);
}

export function importPrism(language) {
  if(prism) {
    return callbackify(prism, () => importPrismLanguage(language));
  }
  const hadBefore = !!window.Prism;
  if(!hadBefore) {
    window.Prism = window.Prism || {};
    window.Prism.manual = true;
  }
  return prism = import('@vendor/prism').then((module) => {
    const Prism = module.default;
    if(!hadBefore) {
      Prism.hooks.add('wrap', (env) => {
        env.classes.forEach((className, i, arr) => {
          arr[i] = 'prism-' + className;
        });
      });
    }
    prism = Prism;
    return importPrismLanguage(language);
  });
}

export function highlightCode(code, _language) {
  return callbackify(importPrism(_language), (imported) => {
    if(!imported) {
      console.error(`Language "${_language}" is not supported`, code);
      return;
    }
    const {prism, language} = imported;
    const html = prism.highlight(code, prism.languages[language], language);
    return html;
  });
}
