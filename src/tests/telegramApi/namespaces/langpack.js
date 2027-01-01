/** The app ships its strings; `world.langStrings` holds what the server translates on top. */
const stringsOf = (world, lang_code) => Object.entries(world.langStrings?.[lang_code] ?? {})
.map(([key, value]) => ({_: 'langPackString', key, value}));

function difference(world, lang_code, version) {
  return {_: 'langPackDifference', lang_code, from_version: version, version, strings: stringsOf(world, lang_code)};
}

export default {
  'langpack.getLangPack'({lang_code}, {world}) {
    return difference(world, lang_code, 0);
  },

  'langpack.getDifference'({lang_code, from_version}, {world}) {
    return difference(world, lang_code, from_version);
  },

  'langpack.getStrings'({lang_code, keys}, {world}) {
    return stringsOf(world, lang_code).filter((string) => keys.includes(string.key));
  },

  'langpack.getLanguages'(params, {world}) {
    return world.languages || [];
  }
};
