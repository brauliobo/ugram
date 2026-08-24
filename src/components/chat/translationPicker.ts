import deferredPromise from '@helpers/cancellablePromise';
import SearchIndex from '@lib/searchIndex';
import Languages from '@lib/tinyld/languages';
import I18n, {i18n} from '@lib/langPack';
import showPickUserPopup from '@components/popups/pickUser';
import Row from '@components/row';

export function pickLanguage<T extends boolean>(
  multi?: T,
  selected?: Array<TranslatableLanguageISO>
): T extends true ? Promise<TranslatableLanguageISO[]> : Promise<TranslatableLanguageISO> {
  const deferred = deferredPromise<TranslatableLanguageISO>();

  const index = new SearchIndex({ignoreCase: true});
  const map: Map<string, [string, string]> = new Map();
  Languages.forEach(([iso2, name]) => {
    const translated = I18n.format(`Language.${iso2}`, true);
    map.set(iso2, [name, translated]);
    index.indexObjectArray(iso2, [iso2, name, translated]);
  });

  const popup = showPickUserPopup({
    peerType: ['custom'],
    renderResultsFunc: (iso2s) => {
      iso2s.forEach((iso2) => {
        const [name, translated] = map.get(iso2 as any as string);
        const row = new Row({
          title: translated,
          subtitle: name,
          clickable: true,
          havePadding: multi
        });

        if(multi) {
          row.container.append(popup.selector.checkbox(popup.selector.selected.has(iso2)));
        }
        row.container.dataset.peerId = '' + iso2;
        popup.selector.list.append(row.container);
      });
    },
    placeholder: 'Search',
    getMoreCustom: async(q) => {
      const filtered = q ? [...index.search(q)] : Languages.map(([iso2]) => iso2);
      return {
        result: filtered as any,
        isEnd: true
      };
    },
    onSelect: (results) => {
      const keys = results.map(({key}) => key);
      deferred.resolve(multi ? keys as any : keys[0]);
    },
    multiSelect: multi,
    titleLangKey: 'Telegram.LanguageViewController',
    checkboxSide: 'left',
    noPlaceholder: true,
    onClose: () => deferred.reject(),
    footerButtonProps: {
      children: i18n('Save')
    }
  });

  // Only in multi-select: `addInitial` in single-select mode counts as a user
  // pick and instantly resolves + closes the popup, and the `add` override is
  // dead anyway (chips are rendered by the selector only when multi is on).
  if(multi && selected) {
    const _add = popup.selector.add.bind(popup.selector);
    popup.selector.add = ({key, scroll}) => {
      const ret = _add({
        key: key,
        title: i18n(`Language.${key as TranslatableLanguageISO}`),
        scroll,
        fallbackIcon: 'check'
      });
      return ret;
    };

    popup.selector.addInitial(selected);
  }

  return deferred as any;
}
