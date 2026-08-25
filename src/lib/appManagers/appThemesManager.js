import { AppManager } from '@appManagers/manager';
export default class AppThemesManager extends AppManager {
    after() {
        this.wallPapers = {};
        this.wallPapersBySlug = {};
        this.rootScope.addEventListener('user_auth', () => {
            this.getThemes();
        });
        return this.appStateManager.getState().then((state) => {
            try {
                this.saveAccountThemes(state.accountThemes);
            }
            catch (err) { }
        });
    }
    saveWallPaper(wallPaper) {
        if (!wallPaper) {
            return wallPaper;
        }
        // const oldWallPaper = this.wallPapers[wallPaper.id];
        // ! IT'S BROKEN NOW. SERVER RETURNS SAME ID FOR DIFFERENT WALLPAPERS
        // if(oldWallPaper) {
        //   console.log('rewrite', {...oldWallPaper}, {...wallPaper});
        // }
        let slug;
        if (wallPaper._ !== 'wallPaperNoFile') {
            slug = wallPaper.slug;
            wallPaper.document = this.appDocsManager.saveDoc(wallPaper.document, { type: 'wallPaper', wallPaperId: wallPaper.id });
        }
        // if(oldWallPaper) {
        //   return Object.assign(oldWallPaper, wallPaper);
        // } else {
        this.wallPapers[wallPaper.id] = wallPaper;
        // }
        if (slug) {
            this.wallPapersBySlug[slug] = wallPaper;
        }
        return wallPaper;
    }
    getWallPaper(inputWallPaper) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.getWallPaper',
            params: { wallpaper: inputWallPaper },
            processResult: (wallPaper) => {
                return this.saveWallPaper(wallPaper);
            }
        });
    }
    getInputWallPaper(wallPaper) {
        if (typeof (wallPaper) === 'string') {
            return { _: 'inputWallPaperSlug', slug: wallPaper };
        }
        else if (wallPaper._ === 'wallPaperNoFile') {
            return { _: 'inputWallPaperNoFile', id: wallPaper.id };
        }
        else {
            return { _: 'inputWallPaper', id: wallPaper.id, access_hash: wallPaper.access_hash };
        }
    }
    getWallPaperById(id) {
        const wallPaper = this.wallPapers[id];
        return this.getWallPaper(this.getInputWallPaper(wallPaper));
    }
    getWallPaperBySlug(slug) {
        const wallPaper = this.wallPapersBySlug[slug];
        if (wallPaper) {
            return wallPaper;
        }
        return this.getWallPaper(this.getInputWallPaper(slug));
    }
    saveAccountThemes(accountThemes) {
        var _a;
        (_a = accountThemes.themes) === null || _a === void 0 ? void 0 : _a.forEach((theme) => {
            if (!theme.settings) {
                return;
            }
            theme.settings.forEach((themeSettings) => {
                themeSettings.wallpaper = this.saveWallPaper(themeSettings.wallpaper);
            });
        });
    }
    async getThemes() {
        var _a;
        const state = await this.appStateManager.getState();
        const oldAccountThemes = state.accountThemes;
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.getThemes',
            params: { format: 'macos', hash: (_a = oldAccountThemes === null || oldAccountThemes === void 0 ? void 0 : oldAccountThemes.hash) !== null && _a !== void 0 ? _a : 0 },
            processResult: async(accountThemes) => {
                if (accountThemes._ === 'account.themesNotModified') {
                    return oldAccountThemes.themes;
                }
                this.saveAccountThemes(accountThemes);
                await this.appStateManager.pushToState('accountThemes', accountThemes);
                return accountThemes.themes;
            }
        });
    }
    getWallPapers() {
        return this.apiManager.invokeApiHashable({ method: 'account.getWallPapers' }).then((accountWallpapers) => {
            const wallPapers = accountWallpapers.wallpapers;
            wallPapers.forEach((wallPaper, idx, arr) => {
                arr[idx] = this.saveWallPaper(wallPaper);
            });
            return wallPapers;
        });
    }
}
