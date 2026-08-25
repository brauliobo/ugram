import '@components/chatTypeMenu/index.js';
import '@components/emptySearchPlaceholder/index.js';

export function mountResidualCompatibilityE2E() {
  const host = document.createElement('section');
  host.className = 'residual-compatibility-e2e-host';
  const menu = document.createElement('chat-type-menu');
  menu.dataset.testid = 'residual-chat-type-menu';
  const placeholder = document.createElement('empty-search-placeholder');
  placeholder.dataset.testid = 'residual-empty-search-placeholder';
  const state = {
    allChats: 0,
    selected: 'all'
  };
  menu.feedProps({
    onChange: (value) => state.selected = value,
    selected: state.selected
  });
  placeholder.feedProps({
    onAllChats: () => state.allChats++
  });
  host.append(menu, placeholder);
  document.body.append(host);
  window.__residualCompatibilityE2E = {
    state,
    select(value) {
      menu.props.selected = value;
    },
    destroy() {
      host.remove();
      delete window.__residualCompatibilityE2E;
    }
  };
  return host;
}
