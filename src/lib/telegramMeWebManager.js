/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import App from '@config/app';
import { MOUNT_CLASS_TO } from '@config/debug';
import Modes from '@config/modes';
import loadScript from '@helpers/dom/loadScript';
import tsNow from '@helpers/tsNow';
import sessionStorage from '@lib/sessionStorage';
const REFRESH_SECONDS = 86400;

export class TelegramMeWebManager {
    constructor() {
        this.disabled = (Modes.test || !App.domains.includes(location.hostname));
    }
    startAuthorization() {
        if(this.disabled) return;
        clearInterval(this.refresh);
        this.refresh = setInterval(() => this.setAuthorized(true), REFRESH_SECONDS * 1000);
        return this.setAuthorized(true);
    }
    setAuthorized(canRedirect) {
        if(!canRedirect) clearInterval(this.refresh);
        if (this.disabled) {
            return;
        }
        return sessionStorage.get('tgme_sync').then((curValue) => {
            const ts = tsNow(true);
            if (canRedirect &&
                (curValue === null || curValue === void 0 ? void 0 : curValue.canRedirect) === canRedirect &&
                (curValue.ts + REFRESH_SECONDS) > ts) {
                return;
            }
            sessionStorage.set({
                tgme_sync: {
                    canRedirect,
                    ts
                }
            });
            const path = `_websync_?authed=${canRedirect ? '1' : '0'}&version=${encodeURIComponent(App.version + ' ' + App.suffix)}`;
            const urls = [
                '//telegram.me/' + path,
                '//t.me/' + path
            ];
            const promises = urls.map((url) => {
                return loadScript(url).then((script) => {
                    script.remove();
                });
            });
            return Promise.all(promises);
        });
    }
}
const telegramMeWebManager = new TelegramMeWebManager();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.telegramMeWebManager = telegramMeWebManager);
export default telegramMeWebManager;
