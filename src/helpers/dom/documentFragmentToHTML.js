import encodeEntities from '@helpers/string/encodeEntities';
export default function documentFragmentToHTML(fragment) {
    return Array.from(fragment.childNodes).map((node) => {
        return node.nodeType === node.TEXT_NODE ? encodeEntities(node.textContent) : node.outerHTML;
    }).join('');
}
