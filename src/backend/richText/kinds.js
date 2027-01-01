import {EntityKind} from '../model/kinds';

export const MARKDOWN_ENTITY_KINDS = {
    '`': EntityKind.CODE,
    '``': EntityKind.PRE,
    '**': EntityKind.BOLD,
    '__': EntityKind.ITALIC,
    '~~': EntityKind.STRIKE,
    '_-_': EntityKind.UNDERLINE,
    '||': EntityKind.SPOILER
};
export const SINGLE_ENTITY_KINDS = new Set([
    EntityKind.PRE,
    EntityKind.CODE,
    EntityKind.FORMATTED_DATE
]);
export const PASS_CONFLICTING_ENTITY_KINDS = new Set([
    EntityKind.EMOJI,
    EntityKind.LINEBREAK,
    EntityKind.CARET
]);
export const PASS_SINGLE_CONFLICTING_ENTITY_KINDS = new Set(PASS_CONFLICTING_ENTITY_KINDS);
export const PASS_SINGLE_CONFLICTING_ENTITY_KINDS_WITH_QUOTE = new Set([
    EntityKind.CODE,
    EntityKind.FORMATTED_DATE
]);
for(const i in MARKDOWN_ENTITY_KINDS) {
    PASS_CONFLICTING_ENTITY_KINDS.add(MARKDOWN_ENTITY_KINDS[i]);
}
