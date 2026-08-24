export default function replaceChildrenPolyfill() {
    if (Node.prototype.replaceChildren === undefined) {
        Node.prototype.replaceChildren = function (...nodes) {
            this.textContent = '';
            // while(this.lastChild) {
            //   this.removeChild(this.lastChild);
            // }
            if (nodes) {
                this.append(...nodes);
            }
        };
    }
}
