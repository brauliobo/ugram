import {toastNew} from '@components/toast';

export async function runCallAction(action) {
  try {
    await action();
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  }
}
