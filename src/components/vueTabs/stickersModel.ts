import type {StickerSet, StickerSetCovered} from '@layer';
import type {MyDocument} from '@appManagers/appDocsManager';
import type Scrollable from '@components/scrollable';
import type ListenerSetter from '@helpers/listenerSetter';
import type {UiManagers} from '@/vue/adapters/managers';

export type StickersManagers = Pick<UiManagers['appStickersManager'], 'getFeaturedStickers' | 'searchStickerSets' | 'getStickerSet' | 'toggleStickerSet'>;

export type StickersTabBridge = {
  container: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  scrollable: Scrollable
};

export type StickersNavigation = {
  ensureSidebarOpen: () => MaybePromise<void>,
  sendDocument: (document: DocId, target: HTMLElement) => MaybePromise<boolean>,
  closeSidebar: () => MaybePromise<void>,
  closeAfterSend?: boolean | (() => MaybePromise<boolean>),
  openSet?: (set: StickerSet.stickerSet) => MaybePromise<void>
};

export type StickersRenderSticker = (document: MyDocument, element: HTMLElement) => MaybePromise<void>;

export function filterStickerSets(coveredSets: StickerSetCovered[], query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if(!normalizedQuery) return coveredSets.map(({set}) => set);

  return coveredSets
  .map(({set}) => set)
  .filter((set) => set.title.toLowerCase().includes(normalizedQuery));
}

export function getStickerSetButtonState(set: StickerSet.stickerSet) {
  return {
    installed: !!set.installed_date,
    label: set.installed_date ? 'Stickers.SearchAdded' : 'Stickers.SearchAdd'
  } as const;
}
