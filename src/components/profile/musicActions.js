import backend from '@backend';
import {toastNew} from '@components/toast';

export async function changeMusic(options) {
  try {
    const {move, ...request} = options;
    await backend.profile.saveMusic(request);
    if(!move) toastNew({langPackKey: options.remove ? 'Music.Removed' : 'Music.Added'});
  } catch {
    toastNew({langPackKey: 'Error.AnError'});
  }
}

export function musicActions(getDocument) {
  return [false, true].map((remove) => ({
    icon: remove ? 'delete' : 'add',
    text: remove ? 'Music.RemoveFromProfile' : 'Music.AddToProfile',
    verify: async() => remove === await backend.profile.isMusicSaved(getDocument().id),
    onClick: () => changeMusic({document: getDocument(), remove})
  }));
}
