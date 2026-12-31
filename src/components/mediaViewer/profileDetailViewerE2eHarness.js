import '@helpers/peerIdPolyfill';
import backend from '@backend';
import {mountProfileDetailViewer} from './profileDetailViewerMount';

const peerId = 424242..toPeerId(false);
const photoOne = {_: 'photo', date: 100, id: 'photo-1', sizes: []};
const photoTwo = {_: 'photo', date: 200, id: 'photo-2', sizes: []};
let current;

function dependencies() {
  const photos = new Map([['photo-1', photoOne], ['photo-2', photoTwo]]);
  Object.assign(backend.files, {
    getPhoto: (id) => photos.get(id),
    getUserPhotos: async() => ({photos: ['photo-1', 'photo-2']})
  });
  Object.assign(backend.profile, {
    getFullPhoto: async() => photoOne
  });
  return {
    downloadManager: {downloadMediaURL: async({media}) => `data:image/svg+xml,${media.id}`},
    getPeer: () => ({first_name: 'Selma', last_name: 'Santos'})
  };
}

function show(options) {
  current?.dispose();
  current = mountProfileDetailViewer({...options, dependencies: dependencies()});
  return current;
}

export function mountProfileDetailViewerE2E() {
  window.__profileDetailViewerE2E = {
    showAvatar() {
      show({kind: 'avatar', peerId, photo: photoOne, photoId: photoOne.id});
    },
    showGift() {
      show({
        gift: {
          collectibleAttributes: {
            backdrop: {center_color: 0x112233, edge_color: 0x334455, name: 'Night'},
            model: {document: {id: 'gift-model'}, name: 'Rose'},
            pattern: {name: 'Petals'}
          },
          raw: {title: 'Rose'}
        },
        kind: 'gift'
      });
    },
    destroy() {
      current?.dispose();
      current = undefined;
      delete window.__profileDetailViewerE2E;
    }
  };
  window.__profileDetailViewerE2E.showAvatar();
  return window.__profileDetailViewerE2E;
}

