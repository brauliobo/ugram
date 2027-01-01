import backend from '@backend';
import parseMarkdownWithModel from '@backend/richText/parseMarkdown';
import rules from '@lib/richTextProcessor/rules';
import {MOUNT_CLASS_TO} from '@config/debug';

export default function parseMarkdown(...args) {
  return parseMarkdownWithModel(backend.model.entity, rules, ...args);
}

MOUNT_CLASS_TO && (MOUNT_CLASS_TO.parseMarkdown = parseMarkdown);
