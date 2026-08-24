var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import forEachReverse from '@helpers/array/forEachReverse';
import safeAssign from '@helpers/object/safeAssign';
export default class ListLoader {
    constructor(options) {
        this.previous = [];
        this.next = [];
        this.reverse = false; // reverse means next = higher msgid
        this.loadCount = 50;
        this.loadWhenLeft = 20;
        this.loadedAllUp = false;
        this.loadedAllDown = false;
        safeAssign(this, options);
    }
    setTargets(previous, next, reverse) {
        this.previous = previous;
        this.next = next;
        this.reverse = reverse;
    }
    get index() {
        return this.count !== undefined ? this.previous.length : -1;
    }
    /* public filter(callback: (item: T, idx: number, arr: T[]) => boolean) {
      const filter = (item: T, idx: number, arr: T[]) => {
        if(!callback(item, idx, arr)) {
          arr.splice(idx, 1);
        }
      };
  
      forEachReverse(this.previous, filter);
      forEachReverse(this.next, filter);
    } */
    reset(loadedAll = false) {
        this.current = undefined;
        this.previous = [];
        this.next = [];
        this.setLoaded(true, loadedAll);
        this.setLoaded(false, loadedAll);
    }
    go(length, dispatchJump = true) {
        var _a;
        let items, item;
        if (length > 0) {
            items = this.next.splice(0, length);
            item = items.pop();
            if (!item) {
                return;
            }
            if (this.current !== undefined)
                items.unshift(this.current);
            this.previous.push(...items);
        }
        else {
            items = this.previous.splice(Math.max(0, this.previous.length + length), -length);
            item = items.shift();
            if (!item) {
                return;
            }
            if (this.current !== undefined)
                items.push(this.current);
            this.next.unshift(...items);
        }
        this.current = item;
        if (this.next.length < this.loadWhenLeft) {
            this.load(!this.reverse);
        }
        if (this.previous.length < this.loadWhenLeft) {
            this.load(this.reverse);
        }
        dispatchJump && ((_a = this.onJump) === null || _a === void 0 ? void 0 : _a.call(this, item, length > 0));
        return this.current;
    }
    unsetCurrent(toPrevious) {
        if (toPrevious)
            this.previous.push(this.current);
        else
            this.next.unshift(this.current);
        this.current = undefined;
    }
    goUnsafe(length, dispatchJump) {
        const leftLength = length > 0 ? Math.max(0, length - this.next.length) : Math.min(0, length + this.previous.length);
        const item = this.go(length, leftLength ? false : dispatchJump);
        /* if(length > 0 ? this.loadedAllUp : this.loadedAllDown) {
          this.unsetCurrent(length > 0);
        } */
        return {
            item: !leftLength ? item : undefined,
            leftLength
        };
    }
    setLoaded(down, value) {
        const isChanged = (down ? this.loadedAllDown : this.loadedAllUp) !== value;
        if (!isChanged) {
            return false;
        }
        if (down)
            this.loadedAllDown = value;
        else
            this.loadedAllUp = value;
        if (!value) {
            if (down)
                this.loadPromiseDown = null;
            else
                this.loadPromiseUp = null;
        }
        return true;
    }
    // нет смысла делать проверку для reverse и loadMediaPromise
    load(older) {
        if (older ? this.loadedAllDown : this.loadedAllUp)
            return Promise.resolve();
        let promise = older ? this.loadPromiseDown : this.loadPromiseUp;
        if (promise)
            return promise;
        let anchor;
        if (older) {
            anchor = this.reverse ? this.previous[0] : this.next[this.next.length - 1];
        }
        else {
            anchor = this.reverse ? this.next[this.next.length - 1] : this.previous[0];
        }
        anchor !== null && anchor !== void 0 ? anchor : (anchor = this.current);
        promise = this.loadMore(anchor, older, this.loadCount).then((result) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            if ((older ? this.loadPromiseDown : this.loadPromiseUp) !== promise) {
                return;
            }
            if (result.items.length < this.loadCount) {
                this.setLoaded(older, true);
            }
            if (this.count === undefined) {
                this.count = result.count || result.items.length;
            }
            const processedArr = [];
            const method = older && !this.reverse ? result.items.forEach.bind(result.items) : forEachReverse.bind(null, result.items);
            method((item) => {
                // * the loader can return holes (a mid without a message behind it), don't feed them to processItem
                if (!item)
                    return;
                const processed = this.processItem ? this.processItem(item) : item;
                if (!processed)
                    return;
                processedArr.push(processed);
            });
            const results = (yield Promise.all(processedArr)).filter(Boolean);
            if ((older ? this.loadPromiseDown : this.loadPromiseUp) !== promise) {
                return;
            }
            if (older) {
                if (this.reverse)
                    this.previous.unshift(...results);
                else
                    this.next.push(...results);
            }
            else {
                if (this.reverse)
                    this.next.push(...results);
                else
                    this.previous.unshift(...results);
            }
            (_a = this.onLoadedMore) === null || _a === void 0 ? void 0 : _a.call(this);
        }), () => { }).then(() => {
            if (older)
                this.loadPromiseDown = null;
            else
                this.loadPromiseUp = null;
        });
        if (older)
            this.loadPromiseDown = promise;
        else
            this.loadPromiseUp = promise;
        return promise;
    }
}
