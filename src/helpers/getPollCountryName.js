import I18n from '@lib/langPack';
import backend from '@backend';
export default function getPollCountryName(iso2) {
    if ((iso2 === null || iso2 === void 0 ? void 0 : iso2.toUpperCase()) === 'FT')
        return 'Fragment';
    const country = I18n.countriesList.find((item) => item.iso2.toLowerCase() === (iso2 === null || iso2 === void 0 ? void 0 : iso2.toLowerCase()));
    return country ? I18n.format(backend.model.auth.countryLabel(country), true) : iso2;
}
