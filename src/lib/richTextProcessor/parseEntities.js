/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import backend from '@backend';
import {EntityKind} from '@backend/model';
import {EMAIL_REG_EXP, FULL_REG_EXP} from '.';
import TLD from '@config/tld';
import checkBrackets from '@lib/richTextProcessor/checkBrackets';
import getEmojiUnified from '@lib/richTextProcessor/getEmojiUnified';

export default function parseEntities(text) {
  const entityModel = backend.model.entity;
  let match;
  let raw = text;
  const entities = [];
  let matchIndex;
  let rawOffset = 0;
  FULL_REG_EXP.lastIndex = 0;
  while((match = raw.match(FULL_REG_EXP))) {
    matchIndex = rawOffset + match.index;
    if(match[3]) { // mentions
      entities.push(entityModel.create(EntityKind.MENTION, {
        offset: matchIndex + match[1].length,
        length: match[2].length + match[3].length
      }));
    } else if(match[4]) {
      if(EMAIL_REG_EXP.test(match[4])) { // email
        entities.push(entityModel.create(EntityKind.EMAIL, {
          offset: matchIndex,
          length: match[4].length
        }));
      } else {
        let url;
        let protocol = match[5];
        const tld = match[6];
        if(tld) { // URL
          if(!protocol && (tld.substr(0, 4) === 'xn--' || TLD.indexOf(tld.toLowerCase()) !== -1)) {
            protocol = 'http://';
          }
          if(protocol) {
            const balanced = checkBrackets(match[4]);
            if(balanced.length !== match[4].length) {
              match[4] = balanced;
            }
            url = (match[5] ? '' : protocol) + match[4];
          }
        } else { // IP address
          url = (match[5] ? '' : 'http://') + match[4];
        }
        if(url) {
          entities.push(entityModel.create(EntityKind.URL, {
            offset: matchIndex,
            length: match[4].length
          }));
        }
      }
    } else if(match[7]) { // New line
      entities.push(entityModel.create(EntityKind.LINEBREAK, {
        offset: matchIndex,
        length: 1
      }));
    } else if(match[8]) { // Emoji
      const unified = getEmojiUnified(match[8]);
      if(unified) {
        entities.push(entityModel.create(EntityKind.EMOJI, {
          offset: matchIndex,
          length: match[8].length,
          unicode: unified
        }));
      }
    } else if(match[11]) { // Hashtag or cashtag
      const isCashtag = match[11][0] === '$';
      const cashtag = isCashtag ? match[11].split('@', 1)[0] : undefined;
      if(!cashtag || cashtag === cashtag.toUpperCase()) {
        entities.push(entityModel.create(isCashtag ? EntityKind.CASHTAG : EntityKind.HASHTAG, {
          offset: matchIndex + (match[10] ? match[10].length : 0),
          length: match[11].length
        }));
      }
    } else if(match[13]) { // Bot command
      entities.push(entityModel.create(EntityKind.BOT_COMMAND, {
        offset: matchIndex + (match[11] ? match[11].length : 0) + (match[12] ? match[12].length : 0),
        length: 1 + match[13].length + (match[14] ? 1 + match[14].length : 0),
        unsafe: true
      }));
    } else if(match[16]) { // Media timestamp
      const timestamp = match[16];
      const splitted = timestamp.split(':');
      const splittedLength = splitted.length;
      const hours = splittedLength === 3 ? +splitted[0] : 0;
      const minutes = +splitted[splittedLength === 3 ? 1 : 0];
      const seconds = +splitted[splittedLength - 1];
      entities.push(entityModel.create(EntityKind.TIMESTAMP, {
        offset: matchIndex + (/\D/.test(match[0][0]) ? 1 : 0),
        length: timestamp.length,
        raw: timestamp,
        time: hours * 3600 + minutes * 60 + seconds
      }));
    }
    raw = raw.substr(match.index + match[0].length);
    rawOffset += match.index + match[0].length;
  }
  return entities;
}
