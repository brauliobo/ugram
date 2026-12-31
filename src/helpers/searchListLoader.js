import forEachReverse from '@helpers/array/forEachReverse';
import filterChatPhotosMessages from '@helpers/filterChatPhotosMessages';
import ListLoader from '@helpers/listLoader';
import backend, {BACKEND_EVENTS} from '@backend';
import {SearchFilterKind} from '@backend/model';

// * the filters whose every result the media viewer shows: a document search also has files it skips
const POSITIONED_FILTERS = new Set([
  SearchFilterKind.PHOTO_VIDEO,
  SearchFilterKind.PHOTOS,
  SearchFilterKind.VIDEO
]);
const GIVEN_RANGE_PAGE = 100;
const GIVEN_RANGE_PAGES = 20;

export default class SearchListLoader extends ListLoader {
  constructor(options = {}) {
    super({
      ...options,
      loadMore: async(anchor, older, loadCount) => {
        const backLimit = older ? 0 : loadCount;
        let offsetId = anchor?.mid ?? this.searchContext.maxId;
        if(!older) offsetId = await backend.messages.incrementMessageId(offsetId, 1);

        const peerId = this.searchContext.peerId || anchor?.peerId;
        return backend.messages.getHistory({
          ...this.searchContext,
          peerId,
          offsetId,
          offsetPeerId: !peerId ? anchor?.peerId : undefined,
          limit: backLimit ? 0 : loadCount,
          backLimit
        }).then((value) => {
          if(!value.messages) {
            value.messages = value.history.map((mid) => backend.messages.peekMessageByPeer(peerId, mid));
          }

          if(this.searchContext.peerId) {
            value.messages.forEach((message) => message && this.searchMids.add(message.mid));
          }

          if(backend.model.message.searchFilterKind(this.searchContext.inputFilter) === SearchFilterKind.CHAT_PHOTOS) {
            filterChatPhotosMessages(value);
          }

          if(value.nextRate) {
            this.searchContext.nextRate = value.nextRate;
          }

          return {count: value.count, items: value.messages};
        });
      },
      processItem: async(message) => {
        const filtered = await this.filterMids([message.mid]);
        if(!filtered.length) {
          return;
        }

        return options.processItem(message);
      }
    });

    this.searchMids = new Set();
    this.givenMids = [];
    this.positionAnchor = undefined;
    this.positionAnchorPromise = undefined;
    this.positionGeneration = 0;

    this.onHistoryDelete = ({peerId, msgs}) => {
      if(peerId === this.searchContext?.peerId) {
        msgs.forEach((mid) => this.searchMids.delete(mid));
        this.resetPositions();
      }

      const shouldBeDeleted = (item) => item.peerId === peerId && msgs.has(item.mid);
      const filter = (item, idx, arr) => {
        if(shouldBeDeleted(item)) {
          arr.splice(idx, 1);
        }
      };

      const length = this.previous.length + this.next.length;
      forEachReverse(this.previous, filter);
      forEachReverse(this.next, filter);

      if(this.current && shouldBeDeleted(this.current)) {
        this.current = undefined;
        if(this.onEmptied) {
          this.onEmptied();
        }
      } else if(this.previous.length + this.next.length !== length) {
        this.onLoadedMore?.();
      }
    };

    this.onHistoryMultiappend = async(message) => {
      const {searchContext} = this;
      if(!searchContext || searchContext.folderId !== undefined) {
        return;
      }

      if(!this.loadedAllUp || this.loadPromiseUp) {
        return;
      }

      if(message.peerId !== searchContext.peerId) {
        return;
      }

      const filtered = await this.filterMids([message.mid]);
      if(this.searchContext !== searchContext) return;
      const targets = (await Promise.all(filtered.map((msg) => this.processItem(msg)))).filter(Boolean);
      if(this.searchContext !== searchContext) return;
      if(!targets.length) {
        return;
      }

      const allTargets = this.previous.concat(this.next, this.current ? [this.current] : []);
      if(allTargets.some((item) => item?.mid === message.mid)) {
        return;
      }

      if(!this.current) {
        this.previous.push(...targets);
      } else {
        this.next.push(...targets);
      }

      filtered.forEach(({mid}) => this.searchMids.add(mid));
      this.resetPositions();
      this.onLoadedMore?.();
    };

    this.onMessageSent = ({message}) => {
      this.onHistoryMultiappend(message);
    };

    backend.events.addEventListener(BACKEND_EVENTS.HISTORY_DELETE, this.onHistoryDelete);
    backend.events.addEventListener(BACKEND_EVENTS.HISTORY_MULTIAPPEND, this.onHistoryMultiappend);
    backend.events.addEventListener(BACKEND_EVENTS.MESSAGE_SENT, this.onMessageSent);

    if(!options.isInner) {
      this.otherSideLoader = new SearchListLoader({...options, isInner: true});
    }
  }

  async filterMids(mids) {
    const storageKey = `${this.searchContext.peerId}_${this.searchContext.isScheduled ? 'scheduled' : 'history'}`;
    let filtered = await backend.messages.filterCachedMessages(
      backend.model.message.searchFilterType(this.searchContext.inputFilter),
      mids,
      storageKey,
      mids.length
    );

    if(this.searchContext.skipSensitive) {
      filtered = filtered.filter((message) => !backend.model.message.isSensitive(message));
    }

    return filtered;
  }

  setSearchContext(context) {
    this.searchContext = context;
    if(this.searchContext.folderId !== undefined) {
      this.loadedAllUp = true;
      if(this.searchContext.nextRate === undefined) {
        this.loadedAllDown = true;
      }
    }

    if(backend.model.message.searchFilterKind(this.searchContext.inputFilter) === SearchFilterKind.CHAT_PHOTOS) {
      this.loadedAllUp = true;
    }

    if(this.searchContext.useSearch === false) {
      this.loadedAllDown = this.loadedAllUp = true;
    }

    if(this.otherSideLoader) {
      this.otherSideLoader.setSearchContext(context);
    }
  }

  getPosition(item) {
    const anchor = this.positionAnchor;
    if(!anchor || !this.searchMids.has(item.mid)) {
      return;
    }

    if(item.mid === anchor.mid) {
      return {position: anchor.position, count: anchor.count};
    }

    const low = Math.min(item.mid, anchor.mid), high = Math.max(item.mid, anchor.mid);
    let distance = 1;
    this.searchMids.forEach((mid) => {
      if(mid > low && mid < high) ++distance;
    });

    return {
      position: anchor.position + ((item.mid > anchor.mid) === this.reverse ? distance : -distance),
      count: anchor.count
    };
  }

  loadPosition(item) {
    const {searchContext} = this;
    if(
      !searchContext?.peerId ||
      searchContext.useSearch === false ||
      searchContext.isScheduled ||
      !POSITIONED_FILTERS.has(backend.model.message.searchFilterKind(searchContext.inputFilter))
    ) {
      return Promise.resolve(undefined);
    }

    this.positionAnchorPromise ??= this.loadPositionAnchor(item);
    return this.positionAnchorPromise.then(() => this.getPosition(item));
  }

  async loadPositionAnchor(item) {
    const {searchContext, reverse} = this;
    const generation = this.positionGeneration;
    const [result, rangeRead] = await Promise.all([
      backend.messages.getHistory({
        ...searchContext,
        offsetId: item.mid,
        limit: 1,
        backLimit: 1,
        needRealOffsetIdOffset: true
      }).catch(() => undefined),
      this.readGivenRange(item).catch(() => undefined)
    ]);

    if(generation !== this.positionGeneration || this.searchContext !== searchContext) {
      return;
    }

    const {count, offsetIdOffset} = result || {};
    if(!rangeRead || result?.history?.[0] !== item.mid || !count || !offsetIdOffset) {
      if(result && result.history?.[0] !== item.mid) {
        this.positionAnchorPromise = undefined;
      }

      return;
    }

    this.searchMids.add(item.mid);
    this.positionAnchor = {
      mid: item.mid,
      position: reverse ? count - offsetIdOffset + 1 : offsetIdOffset,
      count
    };
  }

  async readGivenRange(item) {
    const mids = this.givenMids.concat(item.mid);
    if(mids.length < 2) {
      return true;
    }

    const oldest = Math.min(...mids);
    let offsetId = await backend.messages.incrementMessageId(Math.max(...mids), 1);
    for(let pages = 0; pages < GIVEN_RANGE_PAGES; ++pages) {
      const page = await backend.messages.getHistory({
        ...this.searchContext,
        offsetId,
        limit: GIVEN_RANGE_PAGE
      });

      const history = page.history;
      history.forEach((mid) => this.searchMids.add(mid));
      const last = history[history.length - 1];
      if(history.length < GIVEN_RANGE_PAGE || last <= oldest) {
        return true;
      }

      offsetId = last;
    }

    return false;
  }

  resetPositions() {
    ++this.positionGeneration;
    this.positionAnchor = this.positionAnchorPromise = undefined;
  }

  setTargets(previous, next, reverse) {
    super.setTargets(previous, next, reverse);
    this.givenMids = previous.concat(next).map(({mid}) => mid);
  }

  reset() {
    super.reset();
    this.searchContext = undefined;
    this.searchMids.clear();
    this.givenMids = [];
    this.resetPositions();

    if(this.otherSideLoader) {
      this.otherSideLoader.reset();
    }
  }

  getPrevious(withOtherSide) {
    let previous = this.previous;
    if(this.otherSideLoader && withOtherSide) {
      previous = previous.concat(this.otherSideLoader.previous);
    }
    return previous;
  }

  getNext(withOtherSide) {
    let next = this.next;
    if(this.otherSideLoader && withOtherSide) {
      next = next.concat(this.otherSideLoader.next);
    }
    return next;
  }

  getCurrent() {
    return this.current || this.otherSideLoader?.current;
  }

  goToOtherEnd(length) {
    if(length > 0) return this.go(-this.previous.length);
    else return this.go(this.next.length);
  }

  goRound(length, dispatchJump) {
    let ret;
    if(this.otherSideLoader?.current) {
      ret = this.otherSideLoader.goUnsafe(length, dispatchJump);
      if(ret.item) {
        return ret.item;
      }
      length = ret.leftLength;
      if(!(length > 0 ? this.otherSideLoader.next : this.otherSideLoader.previous).length) {
        const loaded = length > 0 ? this.otherSideLoader.loadedAllUp : this.otherSideLoader.loadedAllDown;
        if(!loaded) {
          return;
        }
        if((length > 0 && (this.otherSideLoader.searchContext.maxId === 1 || this.otherSideLoader.loadedAllDown)) ||
          (length < 0 && (this.otherSideLoader.searchContext.maxId === 0 || this.otherSideLoader.loadedAllUp))) {
          return this.otherSideLoader.goToOtherEnd(length);
        }
        this.otherSideLoader.unsetCurrent(length > 0);
      }
    }

    ret = this.goUnsafe(length, dispatchJump);
    if(!ret.item) {
      if(this.loadedAllUp && this.loadedAllDown) {
        return this.goToOtherEnd(length);
      } else if(this.otherSideLoader) {
        length = ret.leftLength;
        ret = this.otherSideLoader.goUnsafe(length, dispatchJump);
        if(ret.item) {
          this.unsetCurrent(length > 0);
        }
      }
    }

    return ret?.item;
  }

  setCurrent(item) {
    this.current = item;
  }

  setLoaded(down, value) {
    const changed = super.setLoaded(down, value);
    if(
      changed &&
      this.otherSideLoader &&
      value &&
      this.searchContext?.useSearch !== false
    ) {
      const reverse = this.loadedAllUp;
      this.otherSideLoader.setSearchContext({
        ...this.searchContext,
        maxId: reverse ? 1 : 0
      });
      this.otherSideLoader.reverse = this.reverse;
      this.otherSideLoader.setLoaded(reverse, true);
      this.otherSideLoader.load(!reverse);
    }
    return changed;
  }

  cleanup() {
    this.reset();
    backend.events.removeEventListener(BACKEND_EVENTS.HISTORY_DELETE, this.onHistoryDelete);
    backend.events.removeEventListener(BACKEND_EVENTS.HISTORY_MULTIAPPEND, this.onHistoryMultiappend);
    backend.events.removeEventListener(BACKEND_EVENTS.MESSAGE_SENT, this.onMessageSent);
    this.onEmptied = undefined;
    if(this.otherSideLoader) {
      this.otherSideLoader.cleanup();
      this.otherSideLoader = undefined;
    }
  }
}
