import getProxiedManagers from '@lib/getProxiedManagers';
import type {ProxiedManagers} from '@lib/getProxiedManagers';

export type UiManagerName = Exclude<keyof ProxiedManagers, 'apiManager'>;
export type UiManagers = Pick<ProxiedManagers, UiManagerName>;

export interface ManagerAccess {
  get<Name extends UiManagerName>(name: Name): NonNullable<UiManagers[Name]>
}

export function createManagerAccess(source: ProxiedManagers = getProxiedManagers()): ManagerAccess {
  return {
    get(name) {
      if((name as PropertyKey) === 'apiManager') {
        throw new Error('The UI manager adapter does not expose apiManager');
      }

      const manager = source[name];
      if(!manager) {
        throw new Error(`UI manager "${String(name)}" is unavailable`);
      }

      return manager as NonNullable<UiManagers[typeof name]>;
    }
  };
}

export function getUiManager<Name extends UiManagerName>(
  name: Name,
  source?: ProxiedManagers
): NonNullable<UiManagers[Name]> {
  return createManagerAccess(source).get(name);
}
