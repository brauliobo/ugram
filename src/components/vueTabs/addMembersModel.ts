import type AppSelectPeers from '@components/appSelectPeers';
import type {FilterPeerTypeByFunc, SelectSearchPeerType} from '@components/appSelectPeers';
import type {AppManagers} from '@lib/managers';
import type Scrollable from '@components/scrollable';
import type SidebarSlider from '@components/slider';
import type ListenerSetter from '@helpers/listenerSetter';
import type {Middleware} from '@helpers/middleware';
import type {LangPackKey} from '@lib/langPack';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {IsPeerType} from '@appManagers/appPeersManager';

export type AppAddMembersExtraCategory = {
  key: string;
  icon: Icon;
  text: LangPackKey;
  statusLangKey?: LangPackKey;
};

export type AppAddMembersPeerLoader = (
  query: string,
  isCurrent: () => boolean
) => Promise<{
  result: PeerId[],
  isEnd: boolean
}>;

export type AddMembersTabPayload = {
  title: LangPackKey;
  placeholder: LangPackKey;
  type: 'channel' | 'chat' | 'privacy';
  takeOut?: (peerIds: PeerId[], extras?: Set<string>) => Promise<any> | false | void;
  skippable: boolean;
  selectedPeerIds?: PeerId[];
  selectedExtras?: Set<string>;
  extraCategories?: ReadonlyArray<AppAddMembersExtraCategory>;
  extraCategoriesSectionLangKey?: LangPackKey;
  peerType?: SelectSearchPeerType[];
  channelParticipantsPeerId?: PeerId;
  peerLoader?: AppAddMembersPeerLoader;
  exceptSelf?: boolean;
  filterPeerTypeBy?: IsPeerType[] | FilterPeerTypeByFunc;
  limit?: number;
  limitCallback?: () => void;
  attachToPromise?: (promise: Promise<any>) => void;
};

export type AddMembersTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  scrollable: Scrollable,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  managers: AppManagers,
  slider: SidebarSlider
};

export type AddMembersSelectorFactory = (
  options: ConstructorParameters<typeof AppSelectPeers>[0]
) => AppSelectPeers;

export type AddMembersSelection = {
  peerIds: PeerId[],
  extras: Set<string>
};

export function collectAddMembersSelection(selected: readonly (PeerId | string)[]): AddMembersSelection {
  const peerIds: PeerId[] = [];
  const extras = new Set<string>();

  selected.forEach((key) => {
    if(key.isPeerId()) peerIds.push(key.toPeerId());
    else extras.add(key);
  });

  return {peerIds, extras};
}

export function getAddMembersInitialSelection(payload: AddMembersTabPayload) {
  return [
    ...(payload.selectedExtras ? [...payload.selectedExtras] : []),
    ...(payload.selectedPeerIds || [])
  ];
}
