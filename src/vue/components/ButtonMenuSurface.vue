<script setup vapor>
import {onMounted} from 'vue';
import contextMenuController from '@helpers/contextMenuController';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import {getMiddleware} from '@helpers/middleware';
import {TGICO_CLASS} from '@helpers/tgico';
import {IS_MOBILE} from '@environment/userAgent';
import * as langPack from '@lib/langPack';
import * as iconModule from '@components/icon';
import ripple from '@components/ripple';
import wrapAttachBotIcon from '@components/wrappers/attachBotIcon';
import {avatarNew} from '@components/avatarNew';
import IconsReverse from '@/iconsReverse';

defineOptions({
  name: 'ButtonMenuSurface'
});

const props = defineProps({
  buttons: {
    type: Array,
    default: () => []
  },
  radioGroups: {
    type: Array,
    default: undefined
  }
});

function resolveIconGlyph(iconName) {
  if(!iconName) {
    return '';
  }
  if(typeof iconModule.getIconContent === 'function') {
    return iconModule.getIconContent(iconName);
  }
  if(typeof iconModule.default === 'function') {
    return iconModule.default(iconName)?.textContent || '';
  }
  return '';
}

function isRtl() {
  return Boolean(langPack.default?.getIsRTL?.());
}

function buildItemDescriptor(options, id) {
  if(options.element) {
    return {
      id,
      options,
      reused: true
    };
  }

  if(options.secondary) {
    options.multiline = true;
  }

  const iconSplitted = options.icon ? options.icon.split(' ') : null;
  const iconName = !options.iconElement && iconSplitted ? iconSplitted[0] : '';
  const iconExtraClasses = iconSplitted && iconSplitted.length > 1 ? iconSplitted.slice(1).join(' ') : '';
  const rtl = isRtl();
  const iconClasses = iconName ? [
    TGICO_CLASS,
    'btn-menu-item-icon',
    rtl && IconsReverse.has(iconName) ? 'icon-reflect' : ''
  ].filter(Boolean).join(' ') : '';

  const hasInner = Boolean(options.inner);
  const innerIconClasses = hasInner ? [
    TGICO_CLASS,
    'btn-menu-item-icon',
    'btn-menu-item-icon-right',
    rtl && IconsReverse.has('next') ? 'icon-reflect' : ''
  ].filter(Boolean).join(' ') : '';

  const hasField = Boolean(options.checkboxField || options.radioField);
  const isRadio = Boolean(options.radioGroup || options.radioField || options.checkboxField?.input?.type === 'radio');
  const existingSeparatorNode = typeof Node !== 'undefined' && options.separator instanceof Node ? options.separator : null;
  const hasSeparator = Boolean(options.separator === true || options.separatorDown || existingSeparatorNode);

  const itemClasses = [
    'btn-menu-item',
    'rp-overflow',
    iconExtraClasses,
    options.className || '',
    options.danger ? 'danger' : '',
    hasField ? 'has-checkbox' : '',
    options.secondary ? 'is-secondary' : '',
    options.multiline ? 'is-multiline' : '',
    hasInner ? 'has-inner' : '',
    options.asSubmenu ? 'submenu-trigger' : ''
  ].filter(Boolean).join(' ');

  return {
    id,
    options,
    reused: false,
    iconName,
    iconClasses,
    iconGlyph: resolveIconGlyph(iconName),
    hasEmptyIcon: Boolean(!options.iconElement && !iconSplitted && options.emptyIcon),
    hasIconDoc: Boolean(options.iconDoc),
    useTemplateText: !options.textElement && !options.text,
    hasNewBadge: Boolean(options.new),
    hasInner,
    innerIconClasses,
    innerGlyph: hasInner ? resolveIconGlyph('next') : '',
    hasTopSeparator: Boolean(hasSeparator && !options.separatorDown),
    hasBottomSeparator: Boolean(hasSeparator && options.separatorDown),
    existingSeparatorNode,
    itemClasses,
    role: isRadio ? 'menuitemradio' : (hasField ? 'menuitemcheckbox' : 'menuitem'),
    tabindex: options.onClick ? '0' : undefined
  };
}

function buildEntries(buttons, radioGroups) {
  const list = Array.isArray(buttons) ? buttons : [];
  const groupMap = new Map();
  if(Array.isArray(radioGroups)) {
    for(const group of radioGroups) {
      if(group && group.name) {
        groupMap.set(group.name, group);
      }
    }
  }

  const emittedGroups = new Set();
  const result = [];

  for(let i = 0; i < list.length; i++) {
    const button = list[i];
    if(!button) {
      continue;
    }

    if(button.radioGroup && groupMap.has(button.radioGroup)) {
      if(emittedGroups.has(button.radioGroup)) {
        continue;
      }
      emittedGroups.add(button.radioGroup);
      const group = groupMap.get(button.radioGroup);
      const groupButtons = list.filter((candidate) => candidate && candidate.radioGroup === group.name);
      result.push({
        kind: 'radioGroup',
        key: `rg-${group.name}-${i}`,
        group,
        items: groupButtons.map((candidate, idx) => buildItemDescriptor(candidate, `rg-${group.name}-${idx}`))
      });
    } else {
      result.push({
        kind: 'item',
        key: `item-${i}`,
        item: buildItemDescriptor(button, `item-${i}`)
      });
    }
  }

  return result;
}

const entries = buildEntries(props.buttons, props.radioGroups);
const itemRefs = new Map();

function getRefBucket(id) {
  let bucket = itemRefs.get(id);
  if(!bucket) {
    bucket = {};
    itemRefs.set(id, bucket);
  }
  return bucket;
}

function setRef(item, key, el) {
  if(!el) {
    return;
  }
  getRefBucket(item.id)[key] = el;
}

function isEditableTarget(target) {
  if(!target || !(target instanceof Element)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function moveMenuFocus(currentEl, delta) {
  const menu = findUpClassName(currentEl, 'btn-menu');
  if(!menu) {
    return;
  }
  const focusable = Array.from(menu.querySelectorAll('.btn-menu-item[tabindex]'));
  const idx = focusable.indexOf(currentEl);
  if(idx < 0 || !focusable.length) {
    return;
  }
  const next = focusable[(idx + delta + focusable.length) % focusable.length];
  next?.focus?.();
}

function hydrateItem(item) {
  const refs = itemRefs.get(item.id) || {};
  const {options} = item;

  if(item.reused) {
    if(refs.reusedSlotEl) {
      refs.reusedSlotEl.replaceWith(...[options.separator, options.element].filter(Boolean));
    }
    return;
  }

  const el = refs.el;
  if(!el) {
    return;
  }

  options.element = el;

  if(item.hasTopSeparator || item.hasBottomSeparator) {
    const sepEl = item.hasBottomSeparator ? refs.bottomSepEl : refs.topSepEl;
    if(item.existingSeparatorNode && sepEl) {
      sepEl.replaceWith(item.existingSeparatorNode);
    } else if(sepEl) {
      options.separator = sepEl;
    }
  }

  if(IS_MOBILE) {
    ripple(el);
  }

  if(options.iconElement) {
    options.iconElement.classList.add('btn-menu-item-icon');
    el.prepend(options.iconElement);
  }

  if(options.iconDoc && refs.iconDocEl) {
    const isMobile = () => document.documentElement.classList.contains('is-mobile');
    options.loadPromise = wrapAttachBotIcon({
      doc: options.iconDoc,
      element: refs.iconDocEl,
      size: 24,
      textColor: () => isMobile() ? 'secondary-text-color' : 'primary-text-color',
      strokeWidth: () => isMobile() ? .625 : .375
    });
  }

  const beforeTextAnchor = refs.textEl || refs.badgeEl || refs.innerIconEl || null;
  if(options.avatarInfo) {
    const middleware = getMiddleware();
    const prevDispose = options.dispose;
    options.dispose = () => {
      middleware.destroy();
      prevDispose?.();
    };
    const avatar = avatarNew(Object.assign({size: 24}, options.avatarInfo, {middleware}));
    const avatarElement = avatar.element || avatar.node;
    avatarElement.classList.add('btn-menu-item-icon', 'is-external', 'btn-menu-item-avatar');
    if(options.avatarInfo.active) {
      avatarElement.classList.add('active');
    }
    if(beforeTextAnchor) {
      el.insertBefore(avatarElement, beforeTextAnchor);
    } else {
      el.append(avatarElement);
    }
  }

  if(item.useTemplateText && refs.textEl) {
    options.textElement = refs.textEl;
    if(options.regularText) {
      setInnerHTML(refs.textEl, options.regularText);
      refs.textEl.dir = '';
    }
  } else {
    let textElement = options.textElement;
    if(!textElement) {
      textElement = options.textElement = options.text ? langPack.i18n(options.text, options.textArgs) : document.createElement('span');
      if(options.regularText) {
        setInnerHTML(textElement, options.regularText);
        textElement.dir = '';
      }
    }
    textElement.classList?.add('btn-menu-item-text');
    const afterTextAnchor = refs.badgeEl || refs.innerIconEl || null;
    if(afterTextAnchor) {
      el.insertBefore(textElement, afterTextAnchor);
    } else {
      el.append(textElement);
    }
  }

  if(options.new && refs.badgeEl) {
    langPack._i18n(refs.badgeEl, 'New');
  }

  const field = options.checkboxField || options.radioField;
  if(field?.label) {
    if(refs.innerIconEl) {
      el.insertBefore(field.label, refs.innerIconEl);
    } else {
      el.append(field.label);
    }
  }

  if(options.inner) {
    el.inner = options.inner;
  }

  if(options.onClick) {
    const keepOpen = !!field || !!options.keepOpen;
    const handleTrigger = (e) => {
      cancelEvent(e);
      const menu = findUpClassName(e.target, 'btn-menu');
      if(menu && !menu.classList.contains('active')) {
        return;
      }
      options.onClick(e);
      if(options.checkForClose?.() === false) {
        return;
      }
      if(!keepOpen) {
        contextMenuController.close();
      }
      if(field && !options.noCheckboxClickListener) {
        field.checked = field.input?.type === 'radio' ? true : !field.checked;
      }
    };

    attachClickEvent(el, handleTrigger, options.options);

    const onKeyDown = (e) => {
      if(isEditableTarget(e.target)) {
        return;
      }
      if(e.key === 'Enter' || e.key === ' ') {
        handleTrigger(e);
      } else if(e.key === 'ArrowDown') {
        e.preventDefault();
        moveMenuFocus(el, 1);
      } else if(e.key === 'ArrowUp') {
        e.preventDefault();
        moveMenuFocus(el, -1);
      }
    };

    const listenerSetter = options.options?.listenerSetter;
    if(listenerSetter) {
      listenerSetter.add(el)('keydown', onKeyDown);
    } else {
      el.addEventListener('keydown', onKeyDown);
    }
  }
}

function hydrateRadioGroup(entry) {
  const {group, items} = entry;
  items.forEach((item, idx) => {
    const field = item.options.checkboxField || item.options.radioField;
    const input = field?.input;
    if(!input) {
      return;
    }
    input.type = 'radio';
    input.name = group.name;
    input.value = '' + +(idx === group.checked);
    input.checked = idx === group.checked;
    const onChange = (e) => {
      if(input.checked) {
        group.onChange(input.value, e);
      }
    };
    const listenerSetter = item.options.options?.listenerSetter;
    if(listenerSetter) {
      listenerSetter.add(input)('change', onChange);
    } else {
      input.addEventListener('change', onChange);
    }
  });
}

onMounted(() => {
  for(const entry of entries) {
    if(entry.kind === 'radioGroup') {
      for(const item of entry.items) {
        hydrateItem(item);
      }
      hydrateRadioGroup(entry);
    } else {
      hydrateItem(entry.item);
    }
  }
});

defineExpose({
  entries
});
</script>

<template lang="pug">
template(v-for="entry in entries" :key="entry.key")
  form(v-if="entry.kind === 'radioGroup'")
    template(v-for="item in entry.items" :key="item.id")
      span(
        v-if="item.reused"
        style="display:none"
        :ref="(el) => setRef(item, 'reusedSlotEl', el)"
      )
      template(v-if="!item.reused")
        hr(
          v-if="item.hasTopSeparator"
          :ref="(el) => setRef(item, 'topSepEl', el)"
        )
        div(
          :class="item.itemClasses"
          :role="item.role"
          :tabindex="item.tabindex"
          :ref="(el) => setRef(item, 'el', el)"
        )
          span(v-if="item.iconName" :class="item.iconClasses") {{ item.iconGlyph }}
          span.btn-menu-item-icon(v-else-if="item.hasEmptyIcon")
          span.btn-menu-item-icon(
            v-if="item.hasIconDoc"
            :ref="(el) => setRef(item, 'iconDocEl', el)"
          )
          span.btn-menu-item-text(
            v-if="item.useTemplateText"
            :ref="(el) => setRef(item, 'textEl', el)"
          )
          span.btn-menu-item-badge(
            v-if="item.hasNewBadge"
            :ref="(el) => setRef(item, 'badgeEl', el)"
          )
          span(
            v-if="item.hasInner"
            :class="item.innerIconClasses"
            :ref="(el) => setRef(item, 'innerIconEl', el)"
          ) {{ item.innerGlyph }}
        hr(
          v-if="item.hasBottomSeparator"
          :ref="(el) => setRef(item, 'bottomSepEl', el)"
        )
    hr

  template(v-if="entry.kind !== 'radioGroup'")
    span(
      v-if="entry.item.reused"
      style="display:none"
      :ref="(el) => setRef(entry.item, 'reusedSlotEl', el)"
    )
    template(v-if="!entry.item.reused")
      hr(
        v-if="entry.item.hasTopSeparator"
        :ref="(el) => setRef(entry.item, 'topSepEl', el)"
      )
      div(
        :class="entry.item.itemClasses"
        :role="entry.item.role"
        :tabindex="entry.item.tabindex"
        :ref="(el) => setRef(entry.item, 'el', el)"
      )
        span(v-if="entry.item.iconName" :class="entry.item.iconClasses") {{ entry.item.iconGlyph }}
        span.btn-menu-item-icon(v-else-if="entry.item.hasEmptyIcon")
        span.btn-menu-item-icon(
          v-if="entry.item.hasIconDoc"
          :ref="(el) => setRef(entry.item, 'iconDocEl', el)"
        )
        span.btn-menu-item-text(
          v-if="entry.item.useTemplateText"
          :ref="(el) => setRef(entry.item, 'textEl', el)"
        )
        span.btn-menu-item-badge(
          v-if="entry.item.hasNewBadge"
          :ref="(el) => setRef(entry.item, 'badgeEl', el)"
        )
        span(
          v-if="entry.item.hasInner"
          :class="entry.item.innerIconClasses"
          :ref="(el) => setRef(entry.item, 'innerIconEl', el)"
        ) {{ entry.item.innerGlyph }}
      hr(
        v-if="entry.item.hasBottomSeparator"
        :ref="(el) => setRef(entry.item, 'bottomSepEl', el)"
      )
</template>
