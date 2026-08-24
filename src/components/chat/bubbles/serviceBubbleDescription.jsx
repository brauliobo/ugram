import { IconTsx } from '@components/iconTsx';
import { children, createEffect, For, Match, Switch } from 'solid-js';
const ServiceBubbleDescription = (props) => {
    const resolvedChildren = children(() => props.children);
    createEffect(() => {
        const elements = resolvedChildren.toArray();
        elements.forEach((element) => {
            element.classList.add('empty-bubble-placeholder-line');
        });
    });
    return (<>{resolvedChildren()}</>);
};
ServiceBubbleDescription.Title = (props) => (<span class="empty-bubble-placeholder-title center">
    {props.children}
  </span>);
ServiceBubbleDescription.Subtitle = (props) => (<span class="empty-bubble-placeholder-subtitle center">
    {props.children}
  </span>);
ServiceBubbleDescription.List = (props) => (<div class="empty-bubble-placeholder-list">
    <For each={props.each}>
      {(item, index) => (<span class="empty-bubble-placeholder-list-item">
          <Switch>
            <Match when={props.type === 'check'}>
              <IconTsx icon="check" class="empty-bubble-placeholder-list-check"/>
            </Match>
            <Match when={props.type === 'bullet'}>
              <span class="empty-bubble-placeholder-list-bullet">{'•'}</span>
            </Match>
          </Switch>
          {props.children ? props.children(item, index) : props.each[index()]}
        </span>)}
    </For>
  </div>);
ServiceBubbleDescription.Sticker = (props) => (<div class="empty-bubble-placeholder-sticker">{props.children}</div>);
export default ServiceBubbleDescription;
