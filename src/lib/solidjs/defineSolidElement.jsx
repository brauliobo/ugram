var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
import { createEffect, createRoot, untrack } from 'solid-js';
import { createMutable, unwrap } from 'solid-js/store';
import { render } from 'solid-js/web';
/**
 * Defines an HMR capable custom element with solid-js rendering
 *
 * Don't forget to add `if(import.meta.hot) import.meta.hot.accept();` in the file you're
 * declaring the component to take advantage of Hot Module Replacement
 *
 * Note that it might still need a refresh if you change other parameters except the component logic
 *
 * @example
 * // my-element.tsx
 * const MyElement = defineSolidElement({
 *   name: 'my-element',
 *   observedAttributes: ['size', 'something-else'],
 *   // props and attributes are reactive mutable stores, meaning you can also mutate them directly
 *   component: (props: {fancyProp: Date}, attributes, controls: {someAction: () => void}) => {
 *     // component logic in here
 *
 *     // expose some methods to the element
 *     controls.someAction = () => setInternalSignal('to something');
 *
 *     return <>...</>;
 *   }
 * });
 *
 * // used-in-file.ts
 *
 * // Some imports might break the HMR, so you can provide this hot reload guard to prevent page reload
 * import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
 *
 * const el = new MyElement;
 * el.feedProps({fancyProp: new Date});
 * el.HotReloadGuard = SolidJSHotReloadGuardProvider;
 *
 * // Append to DOM after feeding the props, unless it relies solely on attributes, or handles undefined props
 * otherElement.append(el);
 *
 * // Can use attributes if you want
 * el.setAttribute('size', '400');
 *
 * // Use internal methods through the `controls` property
 * el.controls.someAction();
 */
export default function defineSolidElement({ name, component, observedAttributes = [], shadow = false }) {
    var _a;
    //
    // When the module is hot replaced
    if (customElements.get(name)) {
        const previousElementClass = customElements.get(name);
        previousElementClass.swapComponentFromHMR(component);
        return previousElementClass;
    }
    let instances;
    if (import.meta.hot) {
        instances = [];
    }
    const className = burgerToPascal(name);
    const SolidElement = (_a = class extends HTMLElement {
            static swapComponentFromHMR(newComponent) {
                if (import.meta.hot) {
                    SolidElement.Component = newComponent;
                    instances.forEach((instance) => {
                        var _b;
                        (_b = instance === null || instance === void 0 ? void 0 : instance.mount) === null || _b === void 0 ? void 0 : _b.call(instance);
                    });
                }
            }
            static get observedAttributes() {
                return observedAttributes;
            }
            constructor() {
                super();
                /**
                 * Persist props when the component gets mounted / unmounted and allow initialization before the element
                 * is added to the DOM
                 */
                this.savedProps = ((self) => ({
                    get element() {
                        return self;
                    }
                }))(this);
                this.controls = {};
                this.mountPoint = shadow ? this.attachShadow({ mode: 'open' }) : this;
            }
            connectedCallback() {
                this.mount();
                if (import.meta.hot) {
                    instances.push(this);
                }
            }
            disconnectedCallback() {
                this.unmount();
                if (import.meta.hot) {
                    const idx = instances.indexOf(this);
                    if (idx > -1)
                        instances.splice(idx, 1);
                }
            }
            attributeChangedCallback(name, _oldValue, newValue) {
                this.attributesStore[name] = newValue; // Let's hope this will not trigger infinite loops, as the values are compared before updates
            }
            get props() {
                if (this.disposeStores) {
                    return this.propsStore;
                }
                else {
                    return this.savedProps;
                }
            }
            feedProps(props) {
                if (this.disposeStores) {
                    Object.assign(this.propsStore, props);
                }
                else {
                    Object.assign(this.savedProps, props);
                }
            }
            initStores() {
                createRoot(dispose => {
                    this.disposeStores = dispose;
                    this.propsStore = createMutable(this.savedProps);
                    this.attributesStore = createMutable({});
                    createEffect(() => Object.keys(this.attributesStore).forEach(key => {
                        const attributeName = key;
                        const value = this.attributesStore[attributeName];
                        if (this.getAttribute(attributeName) === this.attributesStore[attributeName])
                            return;
                        if (value === null || value === undefined) {
                            this.removeAttribute(attributeName);
                        }
                        else {
                            this.setAttribute(attributeName, value);
                        }
                    }));
                });
            }
            mount() {
                let savedAttributes;
                // can happen only on hmr
                if (this.disposeStores)
                    savedAttributes = unwrap(this.attributesStore);
                this.unmount();
                const ComponentToMount = SolidElement.Component;
                this.initStores();
                if (savedAttributes)
                    Object.assign(this.attributesStore, savedAttributes);
                const Wrapper = this.HotReloadGuard || ((props) => <>{props.children}</>);
                // JSX is mandatory here for cleanup to work!
                this.disposeContent = render(() => <Wrapper>{untrack(() => ComponentToMount(this.propsStore, this.attributesStore, this.controls))}</Wrapper>, this.mountPoint);
            }
            unmount() {
                var _b, _c;
                (_b = this.disposeContent) === null || _b === void 0 ? void 0 : _b.call(this);
                (_c = this.disposeStores) === null || _c === void 0 ? void 0 : _c.call(this);
                this.disposeStores = this.disposeContent = undefined;
                this.mountPoint.replaceChildren(); // Don't leave trash in there
            }
            get [Symbol.toStringTag]() {
                return className;
            }
        },
        __setFunctionName(_a, "SolidElement"),
        /**
         * For HMR
         */
        _a.Component = component,
        _a);
    customElements.define(name, SolidElement);
    return SolidElement;
}
function burgerToPascal(str) {
    return str
        .split('-')
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');
}
