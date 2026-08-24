import liteMode from '@helpers/liteMode';
import { resolveElements } from '@solid-primitives/refs';
import { createListTransition } from '@vendor/createListTransition';
import { createEffect, createRoot, onCleanup } from 'solid-js';
export const TransitionGroup = (props) => {
    const observeElement = (element, callback) => {
        const transition = props.transitions.get(element);
        createEffect((prev) => {
            const t = transition();
            if (prev || t) {
                if (!t) {
                    callback();
                }
                return true;
            }
        });
    };
    const disposers = new Map();
    const exitElement = (element, callback) => {
        createRoot((dispose) => {
            disposers.set(element, dispose);
            observeElement(element, () => {
                dispose();
                callback();
            });
            onCleanup(() => {
                if (disposers.get(element) === dispose) {
                    disposers.delete(element);
                }
            });
        });
    };
    onCleanup(() => {
        disposers.forEach((dispose) => dispose());
    });
    const listTransition = createListTransition(resolveElements(() => props.children).toArray, {
        exitMethod: 'keep-relative',
        onChange: ({ added, removed, finishRemoved }) => {
            var _a;
            for (const element of added) {
                const dispose = disposers.get(element);
                dispose === null || dispose === void 0 ? void 0 : dispose();
            }
            if (((_a = props.noWait) === null || _a === void 0 ? void 0 : _a.call(props)) || !liteMode.isAvailable('animations')) {
                finishRemoved(removed);
                return;
            }
            const filtered = [];
            for (const element of removed) {
                if (!props.transitions.has(element)) {
                    filtered.push(element);
                    continue;
                }
                exitElement(element, () => {
                    finishRemoved([element]);
                });
            }
            if (filtered.length) {
                finishRemoved(filtered);
            }
        }
    });
    return listTransition;
};
