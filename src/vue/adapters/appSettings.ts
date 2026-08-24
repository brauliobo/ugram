import {unwrap} from 'solid-js/store';
import type {StateSettings} from '@config/state';
import {appSettings, setAppSettings} from '@stores/appSettings';
import rootScope from '@lib/rootScope';
import type {BroadcastEvents, RootScope} from '@lib/rootScope';
import type {AdapterCleanup, AdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';

export type DeepReadonly<T> = T extends Function ? T : T extends readonly (infer Item)[] ?
  ReadonlyArray<DeepReadonly<Item>> : T extends object ? {
    readonly [Key in keyof T]: DeepReadonly<T[Key]>
  } : T;

export type AppSettingsSnapshot = DeepReadonly<StateSettings>;
export type SettingsUpdatedEvent = BroadcastEvents['settings_updated'];

export type AppSettingsChange = {
  key: string,
  value: unknown,
  settings: AppSettingsSnapshot
};

export type AppSettingsSource = {
  get: () => StateSettings,
  set: typeof setAppSettings
};

export interface AppSettingsAdapter {
  getSnapshot(): AppSettingsSnapshot,
  set: typeof setAppSettings,
  setPath(path: readonly string[], value: unknown): Promise<void>,
  subscribe(listener: (change: AppSettingsChange) => void, lifecycle: AdapterLifecycle): AdapterCleanup
}

const defaultAppSettingsSource: AppSettingsSource = {
  get: () => unwrap(appSettings) as StateSettings,
  set: setAppSettings
};

export function createAppSettingsSnapshot(settings: StateSettings): AppSettingsSnapshot {
  return structuredClone(settings) as AppSettingsSnapshot;
}

export function createAppSettingsAdapter(
  source: AppSettingsSource = defaultAppSettingsSource,
  eventSource: Pick<RootScope, 'addEventListener' | 'removeEventListener'> = rootScope
): AppSettingsAdapter {
  return {
    getSnapshot: () => createAppSettingsSnapshot(source.get()),
    set: source.set,
    setPath(path, value) {
      const set = source.set as unknown as (...args: unknown[]) => Promise<void>;
      return set(...path, value);
    },
    subscribe(listener, lifecycle) {
      return subscribeToRootScopeEvent(
        'settings_updated',
        ({key, value, settings}: SettingsUpdatedEvent) => listener({
          key,
          value,
          settings: createAppSettingsSnapshot(settings)
        }),
        lifecycle,
        eventSource
      );
    }
  };
}
