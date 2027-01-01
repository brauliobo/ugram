import {mountVueRegion, VueRegionMode} from '@/vue';
import InputField from '@components/inputField';
import confirmationPopup from '@components/confirmationPopup';
import PopupChooseGift from '@components/popups/chooseGiftPopup';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';
import createButtonMenuCheckboxFilters from '@components/buttonMenuCheckboxFilters';
import {ALL_COLLECTIONS_ID, createProfileGiftsStore} from '@components/stargifts/profileStore';
import StarGiftsProfileTabSurface from '@components/stargifts/StarGiftsProfileTab.vue';
import backend from '@backend';

async function openCreateCollectionPopup({actions, peerId}) {
  const inputField = new InputField({
    maxLength: 12,
    placeholder: 'StarGiftCollectionsAddPlaceholder',
    required: true
  });
  try {
    await confirmationPopup({
      titleLangKey: 'StarGiftCollectionsAddTitle',
      descriptionLangKey: 'StarGiftCollectionsAddText',
      inputField,
      button: {langKey: 'Create'}
    });
  } catch {
    return;
  }
  await actions.createCollection(inputField.value, peerId);
}

async function openRenameCollectionPopup({actions, collection, peerId}) {
  const inputField = new InputField({
    maxLength: 12,
    placeholder: 'StarGiftCollectionsAddPlaceholder',
    required: true
  });
  inputField.value = collection.title;
  try {
    await confirmationPopup({
      titleLangKey: 'StarGiftCollectionsRename',
      inputField,
      button: {langKey: 'Edit'}
    });
  } catch {
    return;
  }
  if(inputField.value === collection.title)
    return;
  await actions.renameCollection(collection, inputField.value, peerId);
}

async function openAddGiftsPopup({actions, collectionId, peerId}) {
  const popup = new PopupChooseGift({peerId, selectedCollectionId: collectionId}).show();
  const result = await new Promise((resolve) => popup.addEventListener('finish', resolve));
  if(!result)
    return;
  await actions.addGiftsToCollection(
    collectionId,
    peerId,
    result.selected.map((item) => item.input),
    result.deselected.map((item) => item.input)
  );
}

export function profileStarGiftsButtonMenu(props) {
  const filterGroups = [['unlimited', 'limited', 'upgradable', 'unique'], ['displayed', 'hidden']];
  const {checkboxFields, toggleFilter} = createButtonMenuCheckboxFilters({
    filterGroups,
    getState: () => props.store,
    onChange: (changes) => props.actions?.setFilters(changes)
  });
  const verify = () => props.verify?.() !== false;
  return [
    {
      icon: 'sort_date',
      text: 'StarGiftSortByDate',
      onClick: () => props.actions.setFilters({sort: 'date'}),
      verify: () => verify() && props.store?.sort === 'value'
    },
    {
      icon: 'sort_price',
      text: 'StarGiftSortByValue',
      onClick: () => props.actions.setFilters({sort: 'value'}),
      verify: () => verify() && props.store?.sort === 'date'
    },
    {
      icon: 'folder',
      text: 'StarGiftCollectionsAdd',
      onClick: () => openCreateCollectionPopup({actions: props.actions, peerId: props.peerId}),
      verify: () => verify() && !!props.store?.canManageGifts
    },
    ...['unlimited', 'limited', 'upgradable', 'unique'].map((filter, index) => ({
      checkboxField: checkboxFields[filter],
      text: `StarGiftShow${filter[0].toUpperCase()}${filter.slice(1)}`,
      separator: index === 0,
      onClick: () => toggleFilter(filter),
      verify: () => verify() && !!props.store
    })),
    {
      checkboxField: checkboxFields.displayed,
      text: 'StarGiftShowDisplayed',
      separator: true,
      onClick: () => toggleFilter('displayed'),
      verify: () => verify() && !!props.store?.canManageGifts
    },
    {
      checkboxField: checkboxFields.hidden,
      text: 'StarGiftShowHidden',
      onClick: () => toggleFilter('hidden'),
      verify: () => verify() && !!props.store?.canManageGifts
    }
  ];
}

function createCollectionMenu({actions, store, collection, peerId}) {
  const collectionId = backend.model.gift.collectionId(collection);
  const buttons = [{
    icon: 'link',
    text: 'CopyLink',
    onClick: async() => {
      const link = await actions.getCollectionLink(collectionId, peerId);
      if(!link)
        return;
      copyTextToClipboard(link);
      toastNew({langPackKey: 'LinkCopied'});
    },
    verify: async() => !!await actions.getCollectionLink(collectionId, peerId)
  }];
  if(store.canManageGifts && backend.supports('payments.gifts')) {
    const index = store.collections.findIndex((it) => backend.model.gift.collectionId(it) === collectionId);
    for(const direction of [-1, 1]) {
      if(!store.collections[index + direction]) continue;
      buttons.push({
        icon: direction < 0 ? 'arrow_up' : 'arrow_down',
        text: direction < 0 ? 'MoveUp' : 'MoveDown',
        onClick: () => actions.moveCollection(collectionId, direction).catch(() => toastNew({langPackKey: 'Error.AnError'}))
      });
    }
    buttons.push(
      {
        icon: 'add',
        text: 'StarGiftCollectionsAddGifts',
        onClick: () => openAddGiftsPopup({actions, collectionId, peerId})
      },
      {
        icon: 'edit',
        text: 'StarGiftCollectionsRename',
        onClick: () => openRenameCollectionPopup({actions, collection, peerId})
      },
      {
        icon: 'delete',
        text: 'Delete',
        danger: true,
        onClick: async() => {
          try {
            await confirmationPopup({
              titleLangKey: 'StarGiftCollectionsDeleteTitle',
              descriptionLangKey: 'StarGiftCollectionsDeleteAreYouSure',
              button: {langKey: 'Delete', isDanger: true}
            });
          } catch {
            return;
          }
          await actions.deleteCollection(collectionId, peerId);
        }
      }
    );
  }
  return buttons;
}

export function StarGiftsProfileTab(props) {
  const model = createProfileGiftsStore({
    peerId: props.peerId,
    onCountChange: props.onCountChange,
    initialFilters: props.initialFilters,
    scrollParent: props.scrollParent
  });
  const render = document.createElement('div');
  render.className = 'search-super-content-container search-super-content-gifts';
  const mount = mountVueRegion({
    component: StarGiftsProfileTabSurface,
    mode: VueRegionMode.PURE_VAPOR,
    target: render,
    props: {
      controller: model,
      scrollParent: props.scrollParent,
      onAddGifts: () => openAddGiftsPopup({actions: model.actions, collectionId: model.store.chosenCollection, peerId: props.peerId}),
      onCreateCollection: () => openCreateCollectionPopup({actions: model.actions, peerId: props.peerId}),
      onOpenGift: async(gift) => {
        const canManage = model.store.canManageGifts;
        const channelCreator = canManage && props.peerId.isAnyChat() &&
          backend.model.peer.isCreator(await backend.peers.get(props.peerId));
        PopupStarGiftInfo.open(gift, {canManage, channelCreator});
      },
      onCollectionMenu: (collection) => createCollectionMenu({actions: model.actions, store: model.store, collection, peerId: props.peerId})
    }
  });
  render.destroy = () => {
    mount.unmount();
    model.destroy();
    render.remove();
  };
  return {
    render,
    store: model.store,
    actions: model.actions,
    subscribe: model.subscribe,
    setCollection: (collectionId) => model.actions.setFilters({chosenCollection: collectionId})
  };
}
