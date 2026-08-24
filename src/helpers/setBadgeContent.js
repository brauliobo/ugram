import replaceContent from '@helpers/dom/replaceContent';
export default function setBadgeContent(badge, content) {
    replaceContent(badge, content);
    badge.classList.toggle('is-badge-empty', !content);
}
