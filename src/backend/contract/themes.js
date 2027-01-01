import {defineDomainContract, query} from './declare';

export const themesContract = defineDomainContract({
  domain: 'themes',
  methods: {
    getThemes: query({feature: 'themes'}),
    getWallpaperBySlug: query({feature: 'themes'}),
    getWallpapers: query({feature: 'themes'})
  }
});
