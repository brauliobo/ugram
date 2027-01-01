export default {
  'messages.translateText'({peer, id, text, to_lang}, {world, me, error}) {
    const target = peer && world.peerFromInput(me, peer, error);
    const sources = id ? id.map((mid) => {
      const message = world.message(me, target, mid);
      if(!message) throw error('MSG_ID_INVALID');
      return message.message;
    }) : text.map((item) => item.text);
    const result = sources.map((source) => {
      const translation = world.translations.get(source)?.[to_lang];
      if(!translation) throw error('TRANSLATE_REQ_FAILED');
      return {_: 'textWithEntities', text: translation, entities: []};
    });
    return {_: 'messages.translateResult', result};
  },

  'messages.transcribeAudio'({peer, msg_id}, {world, me, error}) {
    const message = world.message(me, world.peerFromInput(me, peer, error), msg_id);
    if(!message) throw error('MSG_ID_INVALID');
    if(!message.media?.pFlags?.voice) throw error('MSG_VOICE_MISSING');
    const text = world.transcripts.get(message.media.document.id);
    if(!text) throw error('TRANSCRIPTION_FAILED');
    message.transcript = {id: String(message.uid), text};
    return {_: 'messages.transcribedAudio', pFlags: {}, transcription_id: message.transcript.id, text};
  },

  'messages.rateTranscribedAudio'({peer, msg_id, transcription_id, good}, {world, me, error}) {
    const message = world.message(me, world.peerFromInput(me, peer, error), msg_id);
    if(message?.transcript?.id !== String(transcription_id)) return false;
    message.transcript.good = good;
    return true;
  }
};
