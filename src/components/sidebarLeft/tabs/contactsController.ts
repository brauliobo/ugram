import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent, type RootScopeEventSource} from '@/vue/adapters/rootScope';

export type ContactsListAdapter = {
  clear: () => void,
  create: () => void,
  add: (peerId: PeerId) => void,
  delete: (peerId: PeerId) => void
};

export type ContactsControllerOptions = {
  getContactsPeerIds: (query?: string, includeSaved?: boolean, sortBy?: 'online') => Promise<PeerId[]>,
  isContact: (userId: UserId) => Promise<boolean>,
  list: ContactsListAdapter,
  getPageSize: () => number,
  eventSource?: RootScopeEventSource
};

export type ContactsController = {
  open: (query?: string) => Promise<void>,
  loadMore: () => void,
  dispose: () => void
};

export function createContactsController(options: ContactsControllerOptions): ContactsController {
  const lifecycle = createAdapterLifecycle();
  let generation = 0;
  let remaining: PeerId[] = [];
  let listReady = false;

  const renderPage = () => {
    if(!listReady) return;

    const pageSize = Math.max(1, options.getPageSize());
    const page = remaining.splice(0, pageSize);
    page.forEach((peerId) => options.list.add(peerId));
  };

  const onContactsUpdate = async(userId: UserId) => {
    const isContact = await options.isContact(userId);
    if(lifecycle.disposed || !listReady) return;

    const peerId = userId.toPeerId();
    if(isContact) options.list.add(peerId);
    else options.list.delete(peerId);
  };

  subscribeToRootScopeEvent('contacts_update', onContactsUpdate, lifecycle, options.eventSource);

  const open = async(query?: string) => {
    const currentGeneration = ++generation;
    remaining = [];
    listReady = false;
    options.list.clear();

    const contacts = await options.getContactsPeerIds(query, undefined, 'online');
    if(lifecycle.disposed || currentGeneration !== generation) return;

    options.list.create();
    listReady = true;
    remaining = contacts.slice();
    renderPage();
  };

  return {
    open,
    loadMore: renderPage,
    dispose() {
      lifecycle.dispose();
      generation++;
      remaining = [];
      listReady = false;
    }
  };
}
