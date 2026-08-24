var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createResource, on } from 'solid-js';
import classNames from '@helpers/string/classNames';
import { generateTail } from '@components/chat/utils';
import { I18nTsx } from '@helpers/solid/i18n';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import rootScope from '@lib/rootScope';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
function ViaUsername(props) {
    const [resource, ctx] = createResource(() => __awaiter(this, void 0, void 0, function* () {
        const via = document.createElement('span');
        via.innerText = '@' + (yield rootScope.managers.appPeersManager.getPeerUsername(props.botId.toPeerId()));
        via.classList.add('peer-title');
        return via;
    }));
    createEffect(on(() => props.botId, () => ctx.refetch()));
    return <>{resource()}</>;
}
export function BubbleLayout(props) {
    var _a;
    const renderVia = () => (<span class="is-via">
      <I18nTsx key="ViaBot"/>
      {' '}
      <ViaUsername botId={props.via.toPeerId()}/>
    </span>);
    return (<div class={classNames('bubble', props.tail && 'can-have-tail', props.out && 'is-out', (props.group === 'first' || props.group === 'single') && 'is-group-first', (props.group === 'last' || props.group === 'single') && 'is-group-last', props.via && 'must-have-name', props.justMedia && 'just-media', props.replyMarkup && 'with-reply-markup', props.class)}>
      <div class="bubble-content-wrapper">
        <div class="bubble-content" style={props.contentStyle}>
          {props.justMedia ? (<div class="floating-part name-with-reply" dir="auto">
              <div class="name">
                {renderVia()}
              </div>
            </div>) : (<div class={classNames('name floating-part', !props.attachment && 'next-is-message')} dir="auto">
              {renderVia()}
            </div>)}
          {props.attachment}
          {(props.text || props.content) && (<div class={classNames('message spoilers-container', props.attachment && 'mt-shorter')}>
              {(_a = props.content) !== null && _a !== void 0 ? _a : wrapRichText(props.text, { entities: props.textEntities })}
            </div>)}
          {props.tail && generateTail()}
        </div>

        {props.replyMarkup && <ReplyMarkupLayout.Inline rows={props.replyMarkup.rows}/>}
      </div>
    </div>);
}
