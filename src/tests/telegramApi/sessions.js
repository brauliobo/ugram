/** A session the server already knows, as `seedAccount` needs it on the device. */
export function loggedInSession(server, account, number) {
  const hex = (length) => [...crypto.getRandomValues(new Uint8Array(length))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const authKey = hex(256);
  server.authorize(authKey, account);
  return {number, authKey, serverSalt: hex(8), date: server.world.now, user: server.world.userView(account.id, account.id)};
}
