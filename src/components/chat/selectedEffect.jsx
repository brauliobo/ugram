var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createResource, createSignal } from 'solid-js';
import Animated from '@helpers/solid/animations';
import createMiddleware from '@helpers/solid/createMiddleware';
import classNames from '@helpers/string/classNames';
import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
import { fireMessageEffect } from '@components/chat/messageRender';
export default function SelectedEffect(props) {
    const [element, setElement] = createSignal();
    const lastElement = createMemo((prev) => element() || prev);
    const [availableEffects] = createResource(() => __awaiter(this, void 0, void 0, function* () {
        return rootScope.managers.appReactionsManager.getAvailableEffects();
    }));
    createEffect(() => __awaiter(this, void 0, void 0, function* () {
        const effect = props.effect();
        if (!effect || !availableEffects()) {
            setElement();
            return;
        }
        const availableEffect = availableEffects().find((availableEffect) => availableEffect.id === effect);
        let ref;
        const element = (<div class="btn-send-effect" ref={ref}></div>);
        const middlewareHelper = createMiddleware();
        const middleware = middlewareHelper.get();
        const loadPromises = [];
        wrapSticker({
            doc: yield rootScope.managers.appDocsManager.getDoc(availableEffect.static_icon_id),
            div: ref,
            middleware,
            loadPromises,
            width: 20,
            height: 20
        });
        yield Promise.all(loadPromises);
        if (middleware()) {
            setElement(element);
        }
        fireMessageEffect({
            isOut: true,
            effectId: effect,
            element: ref,
            middleware
        });
    }));
    return (<div class={classNames('btn-send-effect-container', element() && 'is-visible')}>
      <Animated type="cross-fade">
        {lastElement()}
      </Animated>
    </div>);
}
