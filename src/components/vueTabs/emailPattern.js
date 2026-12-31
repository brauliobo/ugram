import backend from '@backend';
import {EntityKind} from '@backend/model';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

export function wrapEmailPattern(pattern) {
  if(pattern.includes(' ') || !pattern.includes('*')) return pattern;

  const entities = [];
  for(let index = 0; index < pattern.length;) {
    const start = pattern.indexOf('*', index);
    if(start === -1) break;

    let end = start + 1;
    while(pattern[end] === '*') end++;
    entities.push(backend.model.entity.create(EntityKind.SPOILER, {
      offset: start,
      length: end - start
    }));
    index = end;
  }

  return wrapRichText(pattern, {entities, noTextFormat: true});
}
