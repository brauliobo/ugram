import {For, Match, Show, Switch} from 'solid-js';
import createMiddleware from '@helpers/solid/createMiddleware';
import {i18n, join} from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {useHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
import Space from '@components/space';
import {ChatPhoto} from '@components/sidebarRight/tabs/adminRecentActions/chatPhoto';
import {limitPeerTitleSymbols} from '@components/sidebarRight/tabs/adminRecentActions/constants';
import {KeyValuePair} from '@components/sidebarRight/tabs/adminRecentActions/keyValuePair';
import {LogDiff} from '@components/sidebarRight/tabs/adminRecentActions/logDiff';
import {PreviewMessageButtons} from '@components/sidebarRight/tabs/adminRecentActions/previewMessageButtons';
import {TopicName} from '@components/sidebarRight/tabs/adminRecentActions/topicName';
import {useParticipantClickHandler} from '@components/sidebarRight/tabs/adminRecentActions/utils';
import {
  groupToIconMap,
  resolveAdminLogEntryModel
} from '@components/sidebarRight/tabs/adminRecentActions/logEntryModel';

function RenderText(props) {
  const middleware = createMiddleware().get();
  return <Switch>
    <Match when={props.value?.kind === 'i18n'}>
      {i18n(props.value.key, props.value.args)}
    </Match>
    <Match when={props.value?.kind === 'rich-text'}>
      {wrapRichText(props.value.text, {entities: props.value.entities, middleware})}
    </Match>
    <Match when={props.value?.kind === 'plain'}>{props.value.text}</Match>
    <Match when={props.value?.kind === 'duration'}>
      {join(props.value.parts.map((part) => i18n(part.key, [part.value])), false)}
    </Match>
  </Switch>;
}

function RenderValue(props) {
  const {PeerTitleTsx} = useHotReloadGuard();
  return <Switch>
    <Match when={['i18n', 'rich-text', 'plain', 'duration'].includes(props.value?.kind)}>
      <RenderText value={props.value}/>
    </Match>
    <Match when={props.value?.kind === 'peer-title'}>
      <PeerTitleTsx peerId={props.value.peerId} limitSymbols={limitPeerTitleSymbols}/>
    </Match>
    <Match when={props.value?.kind === 'peer'}>
      <KeyValuePair
        label={<RenderText value={props.value.label}/>}
        value={<PeerTitleTsx peerId={props.value.peerId} limitSymbols={limitPeerTitleSymbols}/>}
        onClick={useParticipantClickHandler(props.value.peerId)}
      />
    </Match>
    <Match when={props.value?.kind === 'photo'}>
      <ChatPhoto
        photo={props.value.photo}
        rounded={props.value.rounded}
        isForum={props.value.isForum}
      />
    </Match>
    <Match when={props.value?.kind === 'topic'}><TopicName topic={props.value.topic}/></Match>
    <Match when={props.value?.kind === 'key-value'}>
      <KeyValuePair
        label={<RenderValue value={props.value.label}/>}
        value={<RenderValue value={props.value.value}/>}
      />
    </Match>
    <Match when={props.value?.kind === 'diff'}>
      <LogDiff
        vertical={props.value.vertical}
        added={<For each={props.value.added}>{(item) => <RenderValue value={item}/>}</For>}
        removed={<For each={props.value.removed}>{(item) => <RenderValue value={item}/>}</For>}
      />
    </Match>
    <Match when={props.value?.kind === 'message-preview'}>
      <PreviewMessageButtons
        channelId={props.value.channelId}
        added={props.value.tone === 'added' ? props.value.message : undefined}
        removed={props.value.tone === 'removed' ? props.value.message : undefined}
        addedKey={props.value.tone === 'added' ? props.value.label.key : undefined}
        removedKey={props.value.tone === 'removed' ? props.value.label.key : undefined}
      />
    </Match>
  </Switch>;
}

function RenderExpandable(props) {
  return <For each={props.items}>{(item, index) => <>
    <Show when={index()}><Space amount={item.kind === 'message-preview' ? '8px' : '4px'}/></Show>
    <RenderValue value={item}/>
  </>}</For>;
}

export const resolveLogEntry = (args) => {
  const model = resolveAdminLogEntryModel(args);
  if(!model) return null;
  return {
    group: model.group,
    model,
    Message: () => <RenderText value={model.actionText}/>,
    ExpandableContent: model.expandable.length ? () => <RenderExpandable items={model.expandable}/> : undefined
  };
};

export {groupToIconMap};
