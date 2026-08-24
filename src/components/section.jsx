import { splitProps } from 'solid-js';
import { i18n } from '@lib/langPack';
import classNames from '@helpers/string/classNames';
const className = 'sidebar-left-section';
const SectionContent = (props) => {
    const [local, rest] = splitProps(props, ['ref', 'class', 'children']);
    return (<div {...rest} ref={local.ref} class={classNames(className + '-content', local.class)}>
      {local.children}
    </div>);
};
const SectionCaption = (props) => {
    return (<SectionContent ref={props.captionRef} class={className + '-caption'}>
      {typeof props.caption === 'string' ?
            i18n(props.caption, props.captionArgs) :
            props.caption}
    </SectionContent>);
};
const Section = (props) => {
    const [, rest] = splitProps(props, ['name', 'nameRef', 'nameArgs', 'nameRight', 'innerClass', 'caption', 'captionArgs', 'captionOld', 'captionTop', 'captionRef', 'noDelimiter', 'noShadow', 'noMarginBottom', 'noContent', 'class', 'contentProps', 'ref']);
    return (<div class={classNames(className + '-container', props.class)} ref={props.ref} {...rest}>
      {props.caption && props.captionTop && <SectionCaption {...props}/>}
      {!props.noContent && (<div class={classNames(className, props.noShadow && 'no-shadow', props.noDelimiter && 'no-delimiter', props.innerClass, props.noMarginBottom && 'no-margin-bottom')}>
          <SectionContent {...props.contentProps}>
            {props.name && (<div ref={props.nameRef} class={classNames('sidebar-left-h2', className + '-name')}>
                {typeof (props.name) === 'string' ? i18n(props.name, props.nameArgs) : props.name}
                {props.nameRight && <div class={className + '-name-right'}>{props.nameRight}</div>}
              </div>)}
            {props.children}
          </SectionContent>
          {props.caption && !props.captionTop && props.captionOld && <SectionCaption {...props}/>}
        </div>)}
      {props.caption && !props.captionTop && !props.captionOld && <SectionCaption {...props}/>}
    </div>);
};
export default Section;
