import type InputSearch from '@components/inputSearch';
import type AppSearch from '@components/appSearch';
import type Scrollable from '@components/scrollable';
import type ListenerSetter from '@helpers/listenerSetter';
import type {Middleware} from '@helpers/middleware';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type PrivateSearchTabPayload = {
  peerId: PeerId,
  threadId?: number,
  onDatePick?: (timestamp: number) => void,
  query?: string
};

export type PrivateSearchTabBridge = VueTabBridge & {
  container: HTMLElement,
  title: HTMLElement,
  scrollable: Scrollable,
  middleware: Middleware,
  listenerSetter: ListenerSetter
};

export type PrivateSearchAdapter = {
  search: AppSearch,
  input: InputSearch,
  dispose: () => void
};

export function getPrivateSearchQuery(payload: PrivateSearchTabPayload) {
  return payload.query || '';
}

export function getPrivateSearchThreadId(payload: PrivateSearchTabPayload) {
  return payload.threadId || 0;
}
