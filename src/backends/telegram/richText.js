import parseEntitiesWithModel from '@backend/richText/parseEntities';
import parseMarkdownWithModel from '@backend/richText/parseMarkdown';
import wrapMessageEntitiesWithModel from '@backend/richText/wrapMessageEntities';
import rules from '@lib/richTextProcessor/rules';
import entityModel from './model/entity';

export const parseEntities = parseEntitiesWithModel.bind(null, entityModel, rules);
export const parseMarkdown = parseMarkdownWithModel.bind(null, entityModel, rules);
export const wrapMessageEntities = wrapMessageEntitiesWithModel.bind(null, entityModel, rules);
