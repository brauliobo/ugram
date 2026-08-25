import {batch, onCleanup, onMount} from 'solid-js';
import {addShortcutListener} from '@helpers/shortcutListener';
import {i18n} from '@lib/langPack';
import {ButtonIconTsx} from '@components/buttonIconTsx';
import ripple from '@components/ripple';
import {useMediaEditorContext} from '@components/mediaEditor/context';
import {moveMediaStateHistory} from '@components/mediaEditor/history';
export default function Topbar(props) {
    const {canFinish, mediaState, editorState} = useMediaEditorContext();
    let doneButton;
    function processHistory(history, otherHistory) {
        batch(() => {
            const historyKey = history === mediaState.history ? 'history' : 'redoHistory';
            const otherHistoryKey = otherHistory === mediaState.history ? 'history' : 'redoHistory';
            if(!moveMediaStateHistory(mediaState, historyKey, otherHistoryKey))
                return;
            editorState.selectedResizableLayer = undefined;
        });
    }
    function onUndo() {
        processHistory(mediaState.history, mediaState.redoHistory);
    }
    function onRedo() {
        processHistory(mediaState.redoHistory, mediaState.history);
    }
    onMount(() => {
        ripple(doneButton);
        const removeListener = addShortcutListener(['Ctrl+KeyZ', 'Ctrl+Shift+KeyZ', 'Ctrl+KeyY'], (combo) => {
            if(combo === 'Ctrl+KeyZ') {
                onUndo();
            }
            else {
                onRedo();
            }
        });
        onCleanup(() => removeListener());
    });
    return (<div class="media-editor__topbar">
      <ButtonIconTsx icon="cross" onClick={props.onClose}/>
      <div class="media-editor__topbar-title">{i18n('Edit')}</div>
      <div class="media-editor__topbar-history-controls">
        <ButtonIconTsx disabled={!mediaState.history.length} onClick={onUndo} icon="undo"/>
        <ButtonIconTsx disabled={!mediaState.redoHistory.length} onClick={onRedo} icon="redo"/>
      </div>
      <div ref={doneButton} class="media-editor__topbar-done" classList={{
            'media-editor__topbar-done--disabled': !canFinish()
        }} onClick={() => {
            if(canFinish())
                props.onFinish();
        }}>
        {i18n('Done')}
      </div>
    </div>);
}
