/** The app ships its strings; the server has no changes to them. */
function difference(lang_code, version) {
  return {_: 'langPackDifference', lang_code, from_version: version, version, strings: []};
}

export default {
  'langpack.getLangPack'({lang_code}) {
    return difference(lang_code, 0);
  },

  'langpack.getDifference'({lang_code, from_version}) {
    return difference(lang_code, from_version);
  },

  'langpack.getStrings'() {
    return [];
  },

  'langpack.getLanguages'() {
    return [];
  }
};
