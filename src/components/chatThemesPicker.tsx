import {createEffect, onCleanup, onMount, Ref} from 'solid-js';
import type {BaseTheme, Theme} from '@layer';
import {createChatThemesPickerController} from '@/vue/chat/chatThemesPickerController';

export type ChatThemesPickerProps = {
  /** Reactive theme.id of the currently selected theme. Empty string = DEFAULT_THEME. */
  selectedId: () => string;
  /** Called when the user picks a tile. */
  onSelect: (theme: Theme) => void;
  /** Reactive base theme for wallpaper rendering. */
  baseTheme?: () => BaseTheme['_'];
  /** Centre the active tile after a base-theme change. */
  recenterOnBaseChange?: boolean;
  class?: string;
  ref?: Ref<HTMLDivElement>;
};

/**
 * Solid compatibility boundary for JSX callers that still use the shared picker
 * (currently the My QR popup and other legacy JSX callers).
 *
 * The picker renderer and theme-preview lifecycle live in the framework-neutral
 * controller; this wrapper only adapts Solid signals to that controller.
 */
export default function ChatThemesPicker(props: ChatThemesPickerProps) {
  let host!: HTMLDivElement;
  const controller = createChatThemesPickerController({
    selectedId: props.selectedId(),
    baseTheme: props.baseTheme?.(),
    recenterOnBaseChange: props.recenterOnBaseChange,
    onSelect: props.onSelect
  });

  createEffect(() => {
    controller.setSelectedId(props.selectedId());
    controller.setBaseTheme(props.baseTheme?.());
  });

  onMount(() => controller.mount(host));
  onCleanup(() => controller.dispose());

  return (
    <div
      class={props.class}
      ref={(element) => {
        host = element;
        if(typeof props.ref === 'function') (props.ref as (el: HTMLDivElement) => void)(element);
      }}
    />
  );
}
