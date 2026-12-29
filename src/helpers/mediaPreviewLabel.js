export function truncatePreviewText(raw, maxLen = 60) {
  if(typeof raw !== 'string') {
    return '';
  }
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if(!normalized) {
    return '';
  }
  if(normalized.length <= maxLen) {
    return normalized;
  }
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function getMediaPreviewLabel(media, {
  emptyLabel = '',
  fallbackLabel = 'Media',
  maxLen = 60,
  documentFallbackLabel = 'File',
  includeFileName = true,
  includePollQuestion = true,
  webPageLabel = ''
} = {}) {
  if(!media || typeof media !== 'object') {
    return emptyLabel;
  }
  switch(media._) {
    case 'messageMediaPhoto':
      return 'Photo';
    case 'messageMediaDocument': {
      const attributes = media.document?.attributes || [];
      let fileName = '';
      for(const attr of attributes) {
        if(attr?._ === 'documentAttributeSticker') {
          return 'Sticker';
        }
        if(attr?._ === 'documentAttributeAnimated') {
          return 'GIF';
        }
        if(attr?._ === 'documentAttributeVideo') {
          return attr.pFlags?.round_message ? 'Video message' : 'Video';
        }
        if(attr?._ === 'documentAttributeAudio') {
          return attr.pFlags?.voice ? 'Voice message' : 'Audio';
        }
        if(includeFileName && attr?._ === 'documentAttributeFilename' && attr.file_name) {
          fileName = attr.file_name;
        }
      }
      return (includeFileName && truncatePreviewText(fileName, maxLen)) || documentFallbackLabel;
    }
    case 'messageMediaPoll': {
      if(includePollQuestion) {
        const question = media.poll?.question;
        const questionText = typeof question === 'string' ? question : question?.text;
        return truncatePreviewText(questionText, maxLen) || 'Poll';
      }
      return 'Poll';
    }
    case 'messageMediaContact':
      return 'Contact';
    case 'messageMediaGeo':
    case 'messageMediaGeoLive':
    case 'messageMediaVenue':
      return 'Location';
    case 'messageMediaDice':
      return truncatePreviewText(media.emoticon, maxLen) || 'Dice';
    case 'messageMediaStory':
      return 'Story';
    case 'messageMediaGiveaway':
    case 'messageMediaGiveawayResults':
      return 'Giveaway';
    case 'messageMediaWebPage':
      return webPageLabel;
    case 'messageMediaEmpty':
      return emptyLabel;
    default:
      return fallbackLabel;
  }
}
