/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ListLoader from '@helpers/listLoader';
/**
 * A `MediaListLoader` implementation that exposes an always-empty playlist.
 *
 * Intended for media that should play in isolation (e.g. a poll's
 * description / explanation audio) — the playback controller still
 * tracks the media as the currently-playing one, but `next` / `previous`
 * navigation does nothing because there is nothing to navigate to.
 *
 * Use the exported `emptyMediaListLoaderFactory` as the
 * `listLoaderFactory` on an `AudioElement`.
 */
export class EmptyMediaListLoader extends ListLoader {
    constructor() {
        super({
            loadMore: () => __awaiter(this, void 0, void 0, function* () { return ({ count: 0, items: [] }); })
        });
        // No prev / no next — we're loaded "to the ends" in both directions.
        this.setLoaded(true, true);
        this.setLoaded(false, true);
    }
    setOptions(options) {
        var _a, _b;
        this.processItem = options.processItem;
        this.loadCount = (_a = options.loadCount) !== null && _a !== void 0 ? _a : 50;
        this.loadWhenLeft = (_b = options.loadWhenLeft) !== null && _b !== void 0 ? _b : 20;
        this.onJump = options.onJump;
        this.onEmptied = options.onEmptied;
        this.onLoadedMore = options.onLoadedMore;
    }
    goRound(_length, _dispatchJump) {
        // Empty playlist: navigation is a no-op.
    }
    getPrevious(_withOtherSide) {
        return [];
    }
    getNext(_withOtherSide) {
        return [];
    }
    setCurrent(item) {
        this.current = item;
    }
    cleanup() {
        // No external resources to release.
    }
}
export const emptyMediaListLoaderFactory = (options) => {
    const loader = new EmptyMediaListLoader();
    loader.setOptions(options);
    return loader;
};
