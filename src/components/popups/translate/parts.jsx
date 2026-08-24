var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { ButtonIconTsx } from '@components/buttonIconTsx';
import { previewStyles } from '@components/popups/previewCard';
import Scrollable from '@components/scrollable2';
import { Skeleton } from '@components/skeleton';
import { toastNew } from '@components/toast';
import { copyTextToClipboard } from '@helpers/clipboard';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import { requestRAF } from '@helpers/solid/requestRAF';
import classNames from '@helpers/string/classNames';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createEffect, createResource, createSignal, Match, Switch } from 'solid-js';
import { Transition } from 'solid-transition-group';
const ResultSkeleton = (props) => {
    return (<Skeleton.Div class={previewStyles.resultSkeleton} secondary style={props.height ? { height: props.height + 'px' } : undefined}/>);
};
export const Result = (props) => {
    const { rootScope, wrapRichText } = useHotReloadGuard();
    const [translation] = createResource(() => props.language, (lang) => rootScope.managers.appTranslationsManager.translateText(Object.assign(Object.assign({}, (props.message ? { peerId: props.message.peerId, mid: props.message.mid } : { text: props.textWithEntities })), { lang })));
    let scrollableRef, scrollableContextRef;
    const [skeletonHeight, setSkeletonHeight] = createSignal();
    // Remember the rendered height so the skeleton keeps the size of the previous result
    // while re-translating (e.g. after switching the language)
    createEffect(() => {
        if (translation.state !== 'ready' && (scrollableRef === null || scrollableRef === void 0 ? void 0 : scrollableRef.isConnected)) {
            setSkeletonHeight(scrollableRef.clientHeight);
        }
    });
    const onCopyClick = () => __awaiter(void 0, void 0, void 0, function* () {
        if (translation.state !== 'ready')
            return;
        const { text, html } = prepareTextWithEntitiesForCopying(translation());
        try {
            yield copyTextToClipboard(text, html, { rethrow: true });
            toastNew({ langPackKey: 'TextCopied' });
        }
        catch (_a) {
            toastNew({ langPackKey: 'TextCopyFailed' });
        }
    });
    return (<>
      <div class={previewStyles.resultHeader}>
        <div class={previewStyles.resultTitleWrapper}>
          {props.title}
          <ButtonIconTsx class={previewStyles.copyButton} classList={{
            [previewStyles.hidden]: translation.state !== 'ready'
        }} icon='copy' onClick={onCopyClick}/>
        </div>
      </div>
      <div class={previewStyles.resultContent}>
        <Transition name='fade-2' mode='outin' onAfterEnter={(el) => {
            if (el === scrollableRef)
                requestRAF(() => {
                    var _a;
                    (_a = scrollableContextRef === null || scrollableContextRef === void 0 ? void 0 : scrollableContextRef.onSizeChange) === null || _a === void 0 ? void 0 : _a.call(scrollableContextRef);
                });
        }}>
          <Switch>
            <Match when={translation.state === 'ready' && translation()} keyed>
              {(text) => (<Scrollable ref={scrollableRef} contextRef={(value) => void (scrollableContextRef = value)} relative class={previewStyles.richTextScrollable} withBorders='manual'>
                  <div class={classNames(previewStyles.richTextScrollableContent, 'spoilers-container')} dir='auto' ref={(el) => { var _a; return (_a = props.wireCaptionClick) === null || _a === void 0 ? void 0 : _a.call(props, el); }}>
                    {wrapRichText(text.text, { textColor: 'primary-text-color', middleware: createMiddleware().get(), entities: text.entities })}
                  </div>
                </Scrollable>)}
            </Match>
            <Match when={translation.state === 'pending' || translation.state === 'refreshing'}>
              <ResultSkeleton height={skeletonHeight()}/>
            </Match>
            <Match when>
              <div class={previewStyles.error}>
                <I18nTsx key='Translate.Error'/>
              </div>
            </Match>
          </Switch>
        </Transition>
      </div>
    </>);
};
