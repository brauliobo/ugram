import {defineDomainContract, command, query} from './declare';

export const themesContract = defineDomainContract({
  domain: 'themes',
  methods: {
    getChatThemes: query({feature: 'themes'}),
    getGiftThemes: query({feature: 'themes'}),
    setChatTheme: command({feature: 'themes'}),
    setChatWallpaper: command({feature: 'themes'}),
    getTheme: query({feature: 'themes'}),
    createTheme: command({feature: 'themes'}),
    updateTheme: command({feature: 'themes'}),
    setThemeSaved: command({feature: 'themes'}),
    installTheme: command({feature: 'themes'}),
    getThemes: query({feature: 'themes'}),
    getWallpaperBySlug: query({feature: 'themes'}),
    refreshWallpapers: query({feature: 'themes'}),
    installWallpaper: command({feature: 'themes'}),
    setWallpaperSaved: command({feature: 'themes'}),
    resetWallpapers: command({feature: 'themes'}),
    getWallpapers: query({feature: 'themes'}),
    uploadWallpaper: command({feature: 'themes'})
  }
});
