var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { animate } from '@helpers/animation';
import liteMode from '@helpers/liteMode';
import { createComputed, createSignal } from 'solid-js';
import { Transition } from 'solid-transition-group';
const transitionTime = 240;
export const HeightTransition = (props) => {
    const [runningAnimations, setRunningAnimations] = createSignal(0);
    const increase = () => setRunningAnimations(prev => prev + 1);
    const decrease = () => setRunningAnimations(prev => prev - 1);
    createComputed(() => {
        if (!props.onRunningAnimations)
            return;
        props.onRunningAnimations(runningAnimations());
    });
    return (<Transition onBeforeEnter={increase} onAfterEnter={() => {
            var _a;
            decrease();
            (_a = props.onAfterEnter) === null || _a === void 0 ? void 0 : _a.call(props);
        }} onBeforeExit={increase} onAfterExit={decrease} onEnter={(_el, done) => __awaiter(void 0, void 0, void 0, function* () {
            const el = _el;
            el.style.height = '0px';
            el.style.opacity = '0';
            animate(() => {
                const targetHeight = el.scrollHeight;
                el.animate([
                    Object.assign({ height: '0px', opacity: 0 }, (props.scale && { transform: 'scale(0.95)', transformOrigin: '75% center' })),
                    Object.assign({ height: `${targetHeight}px`, opacity: 1 }, (props.scale && { transform: 'scale(1)' }))
                ], {
                    duration: liteMode.isAvailable('animations') ? transitionTime : 0,
                    easing: 'ease-in-out'
                }).finished
                    .then(() => {
                    el.style.removeProperty('height');
                    el.style.removeProperty('opacity');
                    done();
                });
            });
        })} onExit={(el, done) => __awaiter(void 0, void 0, void 0, function* () {
            animate(() => {
                el.animate([
                    { height: `${el.scrollHeight}px`, opacity: 1 },
                    { height: '0px', opacity: 0 }
                ], {
                    duration: liteMode.isAvailable('animations') ? transitionTime : 0,
                    fill: 'forwards',
                    easing: 'ease-in-out'
                }).finished.then(done);
            });
        })}>
      {props.children}
    </Transition>);
};
