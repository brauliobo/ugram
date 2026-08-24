import type AppSelectPeers from '@components/appSelectPeers';
import type {Middleware} from '@helpers/middleware';
import type ListenerSetter from '@helpers/listenerSetter';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {IncludedChatsFilter, IncludedChatsSelectionKey, IncludedChatsType} from '@components/vueTabs/includedChatsModel';

export type IncludedChatsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  managers: AppManagers
};

type SelectorAddOptions = Parameters<AppSelectPeers['add']>[0];

export type IncludedChatsSelector = {
  container: HTMLElement,
  list: HTMLElement,
  selected: Set<IncludedChatsSelectionKey>,
  add: (options: SelectorAddOptions) => boolean,
  remove: (key: IncludedChatsSelectionKey, fireOnChange?: boolean) => boolean,
  addInitial: (values: IncludedChatsSelectionKey[]) => void,
  getSelected: () => IncludedChatsSelectionKey[],
  checkbox: (checked?: boolean) => HTMLInputElement,
  destroy: () => void
};

export type IncludedChatsSelectorFactory = (options: {
  appendTo: HTMLElement,
  middleware: Middleware,
  managers: AppManagers,
  onChange: (length: number) => void,
  peerType: ['dialogs'],
  placeholder: 'Search',
  sectionNameLangPackKey: 'FilterChats',
  renderResultsFunc: (peerIds: PeerId[]) => Promise<void>
}) => IncludedChatsSelector;

export type IncludedChatsDialogRenderer = (options: {
  peerId: PeerId,
  container: HTMLElement,
  middleware: Middleware,
  selected: boolean,
  createCheckbox: (checked?: boolean) => HTMLInputElement
}) => MaybePromise<HTMLElement | undefined>;

export type IncludedChatsE2EProps = {
  tab: IncludedChatsTabBridge,
  filter: IncludedChatsFilter,
  type: IncludedChatsType,
  onSetFilter: (filter: IncludedChatsFilter) => void,
  selectorFactory: IncludedChatsSelectorFactory,
  dialogRenderer: IncludedChatsDialogRenderer,
  getAppConfig: () => Promise<Partial<MTAppConfig>>
};
