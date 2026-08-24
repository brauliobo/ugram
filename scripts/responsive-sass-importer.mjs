import {getResponsiveScssSource} from '../src/config/responsive.js';

export const RESPONSIVE_SASS_MODULE = 'responsive-breakpoints';

const responsiveUrl = new URL(`${RESPONSIVE_SASS_MODULE}:tokens`);

const responsiveSassImporter = {
  canonicalize(url) {
    return url === RESPONSIVE_SASS_MODULE ? responsiveUrl : null;
  },
  load(url) {
    if(url.href !== responsiveUrl.href) return null;

    return {
      contents: getResponsiveScssSource(),
      syntax: 'scss'
    };
  }
};

export default responsiveSassImporter;
