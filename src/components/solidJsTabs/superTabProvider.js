import {tabRegistry} from '@components/solidJsTabs/tabRegistry';

let activeContext;

export function withSuperTabContext(tab, callback) {
  const previous = activeContext;
  activeContext = [tab, tabRegistry];
  try {
    return callback();
  }
  finally {
    activeContext = previous;
  }
}

export const SuperTabProvider = (props = {}) => {
  const previous = activeContext;
  activeContext = [props.self, tabRegistry];
  try {
    return typeof props.children === 'function' ? props.children() : props.children;
  }
  finally {
    activeContext = previous;
  }
};
SuperTabProvider.allTabs = tabRegistry;

export const useSuperTab = () => activeContext || [undefined, tabRegistry];
