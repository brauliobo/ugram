import backend from '@backend';

export async function albumMessageIds(message) {
  if(!message) return [];
  const id = backend.model.message.groupedId(message);
  const messages = id ? await backend.messages.getAlbum(id) : [message];
  return messages.map((item) => backend.model.message.contentDetails(item).mid);
}

export async function mainAlbumMessage(message) {
  const id = backend.model.message.groupedId(message);
  return id ? backend.model.message.mainGrouped(await backend.messages.getAlbum(id)) : message;
}

export function peekMainAlbumMessage(message) {
  const id = backend.model.message.groupedId(message);
  return id ? backend.model.message.mainGrouped(backend.messages.peekAlbum(id)) : message;
}
