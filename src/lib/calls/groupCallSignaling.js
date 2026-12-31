export function generateSelfVideo(source, audioSource) {
  return source && {
    _: 'groupCallParticipantVideo',
    pFlags: {},
    endpoint: '',
    source_groups: source.sourceGroups,
    audio_source: audioSource
  };
}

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

export function createRtmpJoinPayload(ssrc) {
  const innerData = {
    fingerprints: [],
    pwd: '',
    ssrc,
    'ssrc-groups': [],
    ufrag: ''
  };
  return {
    _: 'dataJSON',
    data: JSON.stringify(innerData)
  };
}
