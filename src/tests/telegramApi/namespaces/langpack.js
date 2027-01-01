/** The app ships its strings; `world.langStrings` holds what the server translates on top. */
const stringsOf = (world, lang_code) => Object.entries(world.langStrings?.[lang_code] ?? {})
.map(([key, value]) => ({_: 'langPackString', key, value}));

function difference(world, lang_code, from_version) {
  const version = world.langVersions?.[lang_code] ?? Math.max(from_version, 1);
  return {_: 'langPackDifference', lang_code, from_version, version, strings: stringsOf(world, lang_code)};
}

export default {
  'langpack.getLangPack'({lang_code}, {world, error}) {
    if(world.unsupportedLangs?.has(lang_code)) {
      throw error('LANG_CODE_NOT_SUPPORTED');
    }
    return difference(world, lang_code, 0);
  },

  'langpack.getDifference'({lang_code, from_version}, {world, error}) {
    if(world.unsupportedLangs?.has(lang_code)) {
      throw error('LANG_CODE_NOT_SUPPORTED');
    }
    return difference(world, lang_code, from_version);
  },

  'langpack.getStrings'({lang_code, keys}, {world}) {
    return stringsOf(world, lang_code).filter((string) => keys.includes(string.key));
  },

  'langpack.getLanguages'(params, {world}) {
    return world.langCatalog ?? world.languages ?? [];
  },

  'langpack.getLanguage'({lang_code}, {world, error}) {
    const found = (world.langCatalog ?? world.languages ?? []).find((entry) => entry.lang_code === lang_code);
    if(!found) {
      throw error('LANG_CODE_NOT_SUPPORTED');
    }
    return found;
  }
};
