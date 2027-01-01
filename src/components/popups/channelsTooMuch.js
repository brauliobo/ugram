import {BackendErrorKind} from '@backend/model';
import backend from '@backend';
/**
 * expect chat migration
 */
export async function handleChannelsTooMuch(getPromise) {
  try {
    return await getPromise();
  } catch(err) {
    if(backend.model.error.kind(err) === BackendErrorKind.MEMBERSHIP_LIMIT) {
      await showChannelsTooMuchPopup();
      return handleChannelsTooMuch(getPromise);
    }
    throw err;
  }
}

export async function showChannelsTooMuchPopup() {
  const {showChannelsTooMuchPopup: showPopup} = await import('@components/popups/channelsTooMuchPopup');
  return showPopup();
}
