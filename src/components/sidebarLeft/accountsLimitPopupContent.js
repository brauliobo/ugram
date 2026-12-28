import AccountsLimitPopupContentView from '@components/sidebarLeft/AccountsLimitPopupContent.vue';
import {mountSidebarVaporComponent} from '@components/sidebarLeft/pendingSuggestion';

export default function AccountsLimitPopupContent(props = {}) {
  return mountSidebarVaporComponent(
    AccountsLimitPopupContentView,
    {
      onCancel: props.onCancel,
      onSubmit: props.onSubmit
    },
    'accounts-limit-popup-content'
  );
}
