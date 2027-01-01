import {mediaOf} from './media';
import {peerKey, peerUser} from './entities';

export function pollsOf(world) {
  let state = world._contentPolls;
  if(!state) {
    state = {
      nextPollId: 900001,
      polls: new Map(),
      byMessage: new Map()
    };
    world._contentPolls = state;
  }
  return state;
}

const optionHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const toBytes = (value) => value instanceof Uint8Array ? value : Uint8Array.from(value);

export function createPollRecord(world, creatorId, peer, mediaInput) {
  const state = pollsOf(world);
  const pollInput = mediaInput.poll;
  const answers = pollInput.answers.map((answer, idx) => ({
    _: 'pollAnswer',
    pFlags: {},
    text: answer.text,
    option: toBytes(answer.option ?? new Uint8Array([48 + idx])),
    ...(answer.media && {media: answer.media})
  }));
  const poll = {
    _: 'poll',
    id: String(state.nextPollId++),
    pFlags: {...pollInput.pFlags},
    question: pollInput.question,
    answers,
    ...(pollInput.close_period && {close_period: pollInput.close_period}),
    ...(pollInput.close_date && {close_date: pollInput.close_date}),
    ...(pollInput.countries_iso2 && {countries_iso2: pollInput.countries_iso2}),
    hash: 1
  };
  const record = {
    poll,
    creatorId,
    peer,
    correctAnswers: mediaInput.correct_answers ? [...mediaInput.correct_answers] : undefined,
    solution: mediaInput.solution,
    solutionEntities: mediaInput.solution_entities ?? (mediaInput.solution ? [] : undefined),
    votes: new Map(),
    voteDates: new Map()
  };
  state.polls.set(poll.id, record);
  return record;
}

export function attachPollToMessage(world, record, message) {
  record.message = message;
  pollsOf(world).byMessage.set(message.uid, record);
}

export function pollResultsView(world, viewerId, record) {
  const {poll, correctAnswers, solution, solutionEntities, votes} = record;
  const viewerChoices = votes.get(viewerId) || [];
  const hasVoted = viewerChoices.length > 0;
  const revealCorrect = !!poll.pFlags.quiz && (hasVoted || !!poll.pFlags.closed);
  const publicVoters = !!poll.pFlags.public_voters;

  const recentAll = [];
  const results = poll.answers.map((answer, idx) => {
    const key = optionHex(answer.option);
    const votersForOption = [];
    for(const [uid, chosenKeys] of votes.entries()) {
      if(chosenKeys.includes(key)) {
        votersForOption.push(peerUser(uid));
        if(publicVoters && !recentAll.some((p) => p.user_id === uid)) {
          recentAll.push(peerUser(uid));
        }
      }
    }
    const chosen = viewerChoices.includes(key);
    const correct = revealCorrect && !!correctAnswers?.includes(idx);
    return {
      _: 'pollAnswerVoters',
      pFlags: {
        ...(chosen && {chosen: true}),
        ...(correct && {correct: true})
      },
      option: answer.option,
      voters: votersForOption.length,
      recent_voters: publicVoters ? votersForOption.slice(0, 3) : []
    };
  });

  const canViewStats = (record.creatorId === viewerId || votes.size > 0) && !poll.pFlags.closed;
  return {
    _: 'pollResults',
    pFlags: {
      ...(canViewStats && {can_view_stats: true})
    },
    results,
    total_voters: votes.size,
    ...(publicVoters && recentAll.length && {recent_voters: recentAll.slice(0, 3)}),
    ...(revealCorrect && solution && {solution, solution_entities: solutionEntities ?? []})
  };
}

export function pollView(world, viewerId, record) {
  return {
    ...record.poll,
    pFlags: {
      ...record.poll.pFlags,
      ...(record.creatorId === viewerId && {creator: true})
    }
  };
}

export function pollMediaView(world, viewerId, message) {
  if(message.media?._ !== 'messageMediaPoll') {
    return message.media;
  }
  const record = pollsOf(world).byMessage.get(message.uid);
  if(!record) return message.media;
  return {
    ...message.media,
    poll: pollView(world, viewerId, record),
    results: pollResultsView(world, viewerId, record)
  };
}

export function publishPollUpdate(world, userId, record) {
  const {peer, message} = record;
  const recipients = world.isChannel(peer) ?
    [...world.chats.get(peer.channel_id).members] :
    world.recipients(userId, peer).map(([id]) => id);
  const updateFor = (viewerId) => ({
    _: 'updateMessagePoll',
    peer: peer._ === 'peerUser' ? (viewerId === userId ? peer : peerUser(userId)) : peer,
    msg_id: message.id,
    poll_id: record.poll.id,
    poll: pollView(world, viewerId, record),
    results: pollResultsView(world, viewerId, record)
  });
  for(const viewerId of recipients) {
    if(viewerId !== userId) {
      world.publish(viewerId, updateFor(viewerId));
    }
  }
  return updateFor(userId);
}

export function voteOnPoll(world, userId, record, options, error) {
  const {poll, votes, voteDates} = record;
  if(poll.pFlags.closed) {
    throw error('MESSAGE_POLL_CLOSED');
  }
  if(!options.length && poll.pFlags.revoting_disabled) {
    throw error('REVOTE_NOT_ALLOWED');
  }
  const validHexes = new Set(poll.answers.map((answer) => optionHex(answer.option)));
  const chosenHexes = options.map((bytes) => {
    const hex = optionHex(toBytes(bytes));
    if(!validHexes.has(hex)) {
      throw error('OPTION_INVALID');
    }
    return hex;
  });
  if(chosenHexes.length) {
    votes.set(userId, chosenHexes);
    voteDates.set(userId, ++world.now);
  } else {
    votes.delete(userId);
    voteDates.delete(userId);
  }
  return publishPollUpdate(world, userId, record);
}

export function addPollOption(world, userId, record, answerInput, error) {
  const {poll} = record;
  if(poll.pFlags.closed) {
    throw error('MESSAGE_POLL_CLOSED');
  }
  const option = new Uint8Array([48 + poll.answers.length]);
  poll.answers.push({
    _: 'pollAnswer',
    pFlags: {},
    text: answerInput.text,
    option,
    added_by: peerUser(userId),
    date: ++world.now
  });
  poll.hash++;
  return publishPollUpdate(world, userId, record);
}

export function deletePollOption(world, userId, record, optionBytes, error) {
  const {poll, votes} = record;
  if(poll.pFlags.closed) {
    throw error('MESSAGE_POLL_CLOSED');
  }
  const targetHex = optionHex(toBytes(optionBytes));
  const idx = poll.answers.findIndex((answer) => optionHex(answer.option) === targetHex);
  if(idx === -1) {
    throw error('OPTION_INVALID');
  }
  poll.answers.splice(idx, 1);
  for(const [uid, chosen] of votes.entries()) {
    const next = chosen.filter((hex) => hex !== targetHex);
    if(next.length) votes.set(uid, next);
    else votes.delete(uid);
  }
  poll.hash++;
  return publishPollUpdate(world, userId, record);
}

export function applyTodoMediaEdit(world, userId, message, mediaInput) {
  if(mediaInput?._ === 'inputMediaPoll') {
    const record = pollsOf(world).byMessage.get(message.uid);
    if(record) {
      record.poll.pFlags = {...mediaInput.poll.pFlags};
      record.poll.hash++;
      publishPollUpdate(world, userId, record);
    }
    return undefined;
  }
  if(mediaInput?._ === 'inputMediaTodo') {
    const existingIds = new Set(mediaInput.todo.list.map((item) => item.id));
    const completions = (message.media?.completions || []).filter((c) => existingIds.has(c.id));
    return {
      _: 'messageMediaToDo',
      pFlags: {},
      todo: mediaInput.todo,
      ...(completions.length && {completions})
    };
  }
  return undefined;
}

export function sendPollOrTodoMedia(params, {world, me, server, error}) {
  const target = world.peerFromInput(me, params.peer, error);
  const input = params.media;
  const sendMessageUpdates = (sent) => {
    const type = world.isChannel(target) ? 'updateNewChannelMessage' : 'updateNewMessage';
    return server.updates(me, [
      {_: 'updateMessageID', id: sent.message.id, random_id: params.random_id},
      {_: type, message: sent.message, pts: sent.pts, pts_count: 1}
    ]);
  };
  if(input._ === 'inputMediaPoll') {
    const attachedMedia = input.attached_media && mediaOf(world).materializeInputMedia(me, input.attached_media, error);
    const record = createPollRecord(world, me, target, input);
    const media = {
      _: 'messageMediaPoll',
      pFlags: {},
      attached_media: attachedMedia,
      poll: pollView(world, me, record),
      results: pollResultsView(world, me, record)
    };
    const sent = world.send(me, target, {
      text: params.message || '',
      entities: params.entities,
      media,
      replyTo: params.reply_to?.reply_to_msg_id
    });
    attachPollToMessage(world, record, sent.message);
    return sendMessageUpdates(sent);
  }
  if(input._ === 'inputMediaTodo') {
    const user = world.users.get(me);
    if(!user?.premium) {
      throw error('PREMIUM_ACCOUNT_REQUIRED');
    }
    const media = {
      _: 'messageMediaToDo',
      pFlags: {},
      todo: input.todo,
      completions: []
    };
    const sent = world.send(me, target, {
      text: params.message || '',
      entities: params.entities,
      media,
      replyTo: params.reply_to?.reply_to_msg_id
    });
    return sendMessageUpdates(sent);
  }
  return undefined;
}

export {optionHex, peerKey};
