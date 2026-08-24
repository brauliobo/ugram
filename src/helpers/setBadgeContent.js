import replaceContent from '@helpers/dom/replaceContent';
import {createIdentityGlyph} from '@helpers/identityGeometry';
export default function setBadgeContent(badge, content) {
    const text = typeof content === 'string' || typeof content === 'number' ? String(content) : undefined;
    replaceContent(badge, text ? createIdentityGlyph(text, text === '@') : content);
    badge.classList.toggle('is-badge-empty', !content);
}
