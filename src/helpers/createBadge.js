export default function createBadge(tag, size, color) {
    const badge = document.createElement(tag);
    badge.className = `badge badge-${size} badge-${color} is-badge-empty`;
    return badge;
}
