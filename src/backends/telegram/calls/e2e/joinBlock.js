export function isDirectGroupCallInput(input) {
  return input?._ === 'inputGroupCall';
}

export function validateConferenceCallInput(input) {
  if(
    input?._ !== 'inputGroupCall' &&
    input?._ !== 'inputGroupCallSlug' &&
    input?._ !== 'inputGroupCallInviteMessage'
  ) {
    throw new Error(`joinConference: unsupported call ref kind ${input?._}`);
  }
}

export function extractBlocksFromUpdates(updates) {
  if(updates?._ !== 'updates' && updates?._ !== 'updatesCombined') {
    return [];
  }
  for(const u of updates.updates) {
    if(u._ === 'updateGroupCallChainBlocks') {
      return u.blocks;
    }
  }
  return [];
}

export function findInputGroupCallFromUpdates(updates) {
  if(updates?._ !== 'updates' && updates?._ !== 'updatesCombined') {
    return undefined;
  }
  for(const u of updates.updates) {
    if(u._ === 'updateGroupCall' && u.call._ !== 'groupCallDiscarded') {
      return {_: 'inputGroupCall', id: u.call.id, access_hash: u.call.access_hash};
    }
  }
  return undefined;
}

export function createJoinBlockBuilder({worker, invoke, selfUserId, getRef}) {
  let seed;
  let publicKey;
  let selfParticipant;
  let currentJoinBlock;

  async function buildJoinBlock() {
    const [updates, {ensureCryptoReady, randomBytes}, {PrivateKey}] = await Promise.all([
      invoke('appCallsManager', 'getGroupCallChainBlocks', [getRef(), 0, -1, 1]),
      import('@lib/calls/e2e/crypto'),
      import('@lib/calls/e2e/keys')
    ]);
    await invoke('apiUpdatesManager', 'processUpdateMessage', [updates]);
    const blocks = extractBlocksFromUpdates(updates);
    const lastBlock = blocks.length ? blocks[blocks.length - 1] : undefined;
    await ensureCryptoReady();
    if(!seed) {
      seed = randomBytes(32);
      const tempSk = PrivateKey.fromSeed(seed);
      publicKey = new Uint8Array(tempSk.publicKeyBytes);
      tempSk.destroy();
      selfParticipant = {
        userId: selfUserId,
        publicKey,
        canAddUsers: true,
        canRemoveUsers: true,
        version: 0
      };
    }
    return lastBlock ?
      worker.createSelfAddBlock({
        privateSeed: seed,
        previousBlockServer: lastBlock,
        self: selfParticipant
      }) :
      worker.createZeroBlock({
        privateSeed: seed,
        groupState: {participants: [selfParticipant], externalPermissions: 3}
      });
  }

  return {
    async init() {
      currentJoinBlock = await buildJoinBlock();
      return {seed, block: currentJoinBlock};
    },
    getJoinArgs() {
      const ref = getRef();
      return {
        e2eCallInput: !isDirectGroupCallInput(ref) ? ref : undefined,
        e2ePublicKey: publicKey,
        e2eBlock: currentJoinBlock,
        async rebuildBlock() {
          currentJoinBlock = await buildJoinBlock();
          return currentJoinBlock;
        }
      };
    }
  };
}
