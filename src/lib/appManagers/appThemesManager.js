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
    getTheme(theme, format = 'macos') {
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
                    result.themes.forEach((theme) => this.saveTheme(theme));
                }
                return result;
            }
        });
    }
    // Loads chat themes attached to collectible gifts, including pagination.
    getUniqueGiftChatThemes(offset = '', limit = 100, hash = 0) {
        return this.apiManager.invokeApiHashable({
            method: 'account.getUniqueGiftChatThemes',
            params: {offset, limit, hash},
            processResult: (result) => {
                if (result?._ === 'account.chatThemes') {
                    this.appUsersManager?.saveApiUsers(result.users);
                    this.appChatsManager?.saveApiChats(result.chats);
                }
                return result;
            }
        });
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
    installWallPaper(wallPaper, settings) {
        return this.apiManager.invokeApi('account.installWallPaper', {
            wallpaper: this.getInputWallPaper(wallPaper),
            settings
        });
    }
    saveWallPaperToAccount(wallPaper, unsave, settings) {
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
    createTheme({slug = '', title, document, settings} = {}) {
        const hasDocument = document !== undefined;
        const hasSettings = settings !== undefined;
        const flags = (hasDocument ? 4 : 0) | (hasSettings ? 8 : 0);
        return this.apiManager.invokeApi('account.createTheme', {
            flags,
            slug,
            title,
            document: hasDocument && document?._ !== 'inputDocument' ? getDocumentInput(document) : document,
            settings
        }).then((theme) => this.saveTheme(theme));
    }
    updateTheme(theme, {format = 'macos', slug, title, document, settings} = {}) {
        const flags = (slug === undefined ? 0 : 1) | (title === undefined ? 0 : 2) |
            (document === undefined ? 0 : 4) | (settings === undefined ? 0 : 8);
        return this.apiManager.invokeApi('account.updateTheme', {
            flags,
            format,
            theme: this.getInputTheme(theme),
            slug,
            title,
            document: document !== undefined && document?._ !== 'inputDocument' ? getDocumentInput(document) : document,
            settings
        }).then((updatedTheme) => this.saveTheme(updatedTheme));
    }
    // Uploads a theme bundle and optional preview before create/update consumes it.
    async uploadTheme(file, thumbnail, {fileName = file?.name || 'theme.tdesktop-theme', mimeType = file?.type || 'application/x-tgtheme-macos'} = {}) {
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
        return this.appDocsManager?.saveDoc(result, {type: 'theme'}) || result;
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
