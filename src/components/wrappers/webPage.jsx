import { getDirection } from '@helpers/dom/setInnerHTML';
import classNames from '@helpers/string/classNames';
import { IconTsx } from '@components/iconTsx';
import { Ripple } from '@components/rippleTsx';
import { Dynamic } from 'solid-js/web';
const className = 'webpage';
function WebPageFooter(props) {
    return (props === null || props === void 0 ? void 0 : props.content) && (<div dir={getDirection()} class={classNames(`${className}-footer`, props.link && 'is-link', props.text && 'is-text', !props.text && 'is-button')} ref={props.ref}>
      {props.content}
      {props.link && <IconTsx icon="arrow_next" class={`${className}-footer-icon`}/>}
    </div>);
}
function WebPageName(props) {
    return (props === null || props === void 0 ? void 0 : props.content) && (<div dir={getDirection()} class={`${className}-name`}>
      <strong>
        {props.content}
      </strong>
      {props.tip && (<span class={`${className}-name-tip`} onClick={props.tip.onClick}>
          {props.tip.content}
        </span>)}
    </div>);
}
function WebPageTitle(text) {
    return text && (<div dir={getDirection()} class={`${className}-title`}>
      <strong>
        {text}
      </strong>
    </div>);
}
function WebPageText(props) {
    return (<div dir={getDirection()} class={`${className}-text`}>
      {props.children}
    </div>);
}
function WebPageMedia(props) {
    if (!props) {
        return;
    }
    const _className = `${className}-preview`;
    const withDocument = props.hasDocument && `${_className}-with-document`;
    if (props.content) {
        props.content.classList.add(...[_className, withDocument].filter(Boolean));
    }
    return (<div class={`${className}-preview-resizer`}>
      {props.content || <div ref={props.ref} class={classNames(_className, withDocument)}></div>}
    </div>);
}
export default function WebPageBox(props) {
    var _a, _b, _c, _d;
    const viewButton = WebPageFooter(props.footer);
    const siteName = WebPageName(props.name);
    const titleDiv = WebPageTitle(props.title);
    const previewResizer = WebPageMedia(props.media);
    const contentDiv = (<div class={classNames(`${className}-content`, ((_a = props.media) === null || _a === void 0 ? void 0 : _a.hasDocument) && 'has-document', props.minContent && 'min-content')}>
      {((_b = props.media) === null || _b === void 0 ? void 0 : _b.position) === 'top' && previewResizer}
      {siteName}
      {titleDiv}
      {props.text && <WebPageText>{props.text}</WebPageText>}
      {((_c = props.media) === null || _c === void 0 ? void 0 : _c.position) === 'bottom' && previewResizer}
      {viewButton}
    </div>);
    const quote = (<div class={classNames(`${className}-quote`, 'quote-like-border')}>
      {contentDiv}
    </div>);
    const ret = (<Dynamic component={props.clickable ? 'a' : 'div'} ref={props.ref} class={classNames(className, 'quote-like', props.clickable && 'quote-like-hoverable', ((_d = props.media) === null || _d === void 0 ? void 0 : _d.photoSize) && `has-${props.media.photoSize}-photo`)}>
      {quote}
    </Dynamic>);
    if (!props.clickable) {
        return ret;
    }
    return (<Ripple>{ret}</Ripple>);
}
