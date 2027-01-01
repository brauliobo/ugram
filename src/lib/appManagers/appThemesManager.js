import { AppManager } from '@appManagers/manager';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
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
    getInputTheme(theme) {
        if (typeof theme === 'string') {
            return {_: 'inputThemeSlug', slug: theme};
        }
        if (theme?._ === 'inputTheme' || theme?._ === 'inputThemeSlug') {
            return theme;
        }
        return {
            _: 'inputTheme',
            id: theme.id,
            access_hash: theme.access_hash
        };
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
            params: { format: 'tdesktop', hash: (_a = oldAccountThemes === null || oldAccountThemes === void 0 ? void 0 : oldAccountThemes.hash) !== null && _a !== void 0 ? _a : 0 },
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
    getTheme(theme, format = 'tdesktop') {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.getTheme',
            params: {
                format,
                theme: this.getInputTheme(theme)
            },
            processResult: (result) => this.saveTheme(result)
        });
    }
    getChatThemes(hash = 0) {
        return this.apiManager.invokeApiHashable({
            method: 'account.getChatThemes',
            params: {hash},
            processResult: (result) => {
                if (result._ === 'account.themes') {
                    this.chatThemes = new Map(result.themes.map((theme) => [theme.emoticon, this.saveTheme(theme)]));
                }
                return result;
            }
        });
    }
    getUniqueGiftChatThemes(offset = '', limit = 100, hash = 0) {
        return this.apiManager.invokeApiHashable({
            method: 'account.getUniqueGiftChatThemes',
            params: {offset, limit, hash},
            processResult: (result) => {
                if (result?._ === 'account.chatThemes') {
                    this.appPeersManager.saveApiPeers(result);
                    for(const theme of result.themes) this.saveChatTheme(theme);
                }
                return result;
            }
        });
    }
    saveChatTheme(theme) {
        if(theme?._ !== 'chatThemeUniqueGift') return;
        for(const settings of theme.theme_settings) this.saveWallPaper(settings.wallpaper);
    }
    getMultiWallPapers(wallPapers) {
        return this.apiManager.invokeApi('account.getMultiWallPapers', {
            wallpapers: wallPapers.map((wallPaper) => this.getInputWallPaper(wallPaper))
        }).then((result) => {
            result.forEach((wallPaper, index) => {
                result[index] = this.saveWallPaper(wallPaper);
            });
            return result;
        });
    }
    installWallPaper(wallPaper, settings = wallPaper.settings || {_: 'wallPaperSettings', pFlags: {}}) {
        return this.apiManager.invokeApi('account.installWallPaper', {
            wallpaper: this.getInputWallPaper(wallPaper),
            settings
        });
    }
    saveWallPaperToAccount(wallPaper, unsave, settings = wallPaper.settings || {_: 'wallPaperSettings', pFlags: {}}) {
        return this.apiManager.invokeApi('account.saveWallPaper', {
            wallpaper: this.getInputWallPaper(wallPaper),
            unsave,
            settings
        });
    }
    resetWallPapers() {
        return this.apiManager.invokeApiSingle('account.resetWallPapers');
    }
    saveThemeToAccount(theme, unsave) {
        return this.apiManager.invokeApi('account.saveTheme', {
            theme: this.getInputTheme(theme),
            unsave
        });
    }
    installTheme(theme, {dark = false, format, baseTheme} = {}) {
        const hasTheme = theme !== undefined && theme !== null;
        const hasFormat = format !== undefined;
        const hasBaseTheme = baseTheme !== undefined;
        const flags = (dark ? 1 : 0) | (hasTheme ? 2 : 0) | (hasFormat ? 4 : 0) | (hasBaseTheme ? 8 : 0);
        return this.apiManager.invokeApi('account.installTheme', {
            flags,
            dark: dark || undefined,
            theme: hasTheme ? this.getInputTheme(theme) : undefined,
            format,
            base_theme: baseTheme
        });
    }
    async themeChanges({title, slug, file, settings}) {
        const document = file && await this.uploadTheme(file);
        return {
            flags: (document ? 4 : 0) | (settings ? 8 : 0),
            title,
            slug,
            document: document && getDocumentInput(document),
            settings: settings?.map((entry) => {
                const {base_theme, accent_color, message_colors, outbox_accent_color, wallpaper} = entry;
                const useWallpaper = wallpaper?.settings && (wallpaper._ === 'wallPaperNoFile' || wallpaper.access_hash);
                return {
                    _: 'inputThemeSettings',
                    flags: (message_colors ? 1 : 0) | (useWallpaper ? 2 : 0) |
                        (entry.pFlags.message_colors_animated ? 4 : 0) | (outbox_accent_color !== undefined ? 8 : 0),
                    base_theme, accent_color, message_colors, outbox_accent_color,
                    wallpaper: useWallpaper ? this.getInputWallPaper(wallpaper) : undefined,
                    wallpaper_settings: useWallpaper ? wallpaper.settings : undefined
                };
            })
        };
    }
    async createTheme(options) {
        const params = await this.themeChanges(options);
        return this.saveTheme(await this.apiManager.invokeApi('account.createTheme', params));
    }
    async updateTheme(theme, options) {
        const params = await this.themeChanges(options);
        return this.saveTheme(await this.apiManager.invokeApi('account.updateTheme', {
            ...params,
            flags: params.flags | 3,
            format: 'tdesktop',
            theme: this.getInputTheme(theme)
        }));
    }
    async uploadTheme(file, thumbnail, {fileName = file?.name || 'theme.tdesktop-theme', mimeType = 'application/x-tgtheme-tdesktop'} = {}) {
        const upload = async(source, fallbackName) => source?._ === 'inputFile' ? source : this.apiFileManager.upload({
            file: source,
            fileName: source?.name || fallbackName
        });
        const inputFile = await upload(file, fileName);
        const inputThumbnail = thumbnail ? await upload(thumbnail, 'theme-thumb.jpg') : undefined;
        const result = await this.apiManager.invokeApi('account.uploadTheme', {
            flags: inputThumbnail ? 1 : 0,
            file: inputFile,
            thumb: inputThumbnail,
            file_name: fileName,
            mime_type: mimeType
        });
        return this.appDocsManager.saveDoc(result, {type: 'theme'});
    }
    saveTheme(theme) {
        if (!theme) {
            return theme;
        }
        if (theme.document) {
            theme.document = this.appDocsManager.saveDoc(theme.document, {type: 'theme'});
        }
        if (theme.settings) {
            theme.settings.forEach((settings) => {
                settings.wallpaper = this.saveWallPaper(settings.wallpaper);
            });
        }
        this.themesById ??= {};
        this.themesById[theme.id] = theme;
        return theme;
    }
}
