import {createEffect, For, onCleanup, Show} from 'solid-js';
import {IconTsx} from '@components/iconTsx';
import {getUserProfileDialogMoreActions} from './userProfileDialogController';
import {ProfileDialogSection} from './userProfileDialogModel';
import styles from './userProfileDialogSurface.module.scss';

function ProfileActionButton(props) {
  return (<button ref={props.ref} type="button" class={styles.action} onClick={props.onClick} disabled={props.disabled} aria-label={props.label}>
    <IconTsx icon={props.icon} class={styles.actionIcon}/>
    <span class={styles.actionLabel}>{props.label}</span>
  </button>);
}

export function UserProfileDialogActions(props) {
  let disposeMenu;
  let moreButton;
  const moreActions = () => getUserProfileDialogMoreActions()
    .filter((item) => props.capabilities[item.capability])
    .map((item) => ({
      ...item,
      label: props.labels[item.action],
      onSelect: () => props.controller[item.action]()
    }));
  const toggleMute = async() => {
    await props.controller.toggleMute(!props.muted);
    await props.refreshMuted?.();
  };

  createEffect(() => {
    const items = moreActions();
    disposeMenu?.();
    disposeMenu = props.renderMenu({
      anchor: moreButton,
      items
    });
  });
  onCleanup(() => disposeMenu?.());

  return (<div class={styles.actions} data-testid="profile-primary-actions">
    <ProfileActionButton icon="message" label={props.labels.message} onClick={props.controller.message} disabled={!props.capabilities.message}/>
    <ProfileActionButton icon={props.muted ? 'unmute' : 'mute'} label={props.muted ? props.labels.unmute : props.labels.mute} onClick={toggleMute}/>
    <ProfileActionButton icon="phone" label={props.labels.call} onClick={props.controller.call} disabled={!props.capabilities.call}/>
    <ProfileActionButton ref={(element) => moreButton = element} icon="more" label={props.labels.more}/>
  </div>);
}

function ProfileInfoRow(props) {
  return props.renderInfoRow({
    class: props.class,
    icon: props.icon,
    label: props.label,
    onActivate: props.onActivate,
    subtitle: props.subtitle,
    trailingIcon: props.trailingIcon
  });
}

export function UserProfileDialogSections(props) {
  const entry = (section) => props.entries.find((item) => item.section === section);

  return (<Show when={!props.loading} fallback={<div class={styles.loading} data-testid="profile-sections-loading">
    <div class={styles.loadingLine}/>
    <div class={styles.loadingLine}/>
  </div>}>
    <Show when={props.dataCenter}>
      <section class={styles.section}>
        <ProfileInfoRow
          renderInfoRow={props.renderInfoRow}
          class={styles.sectionRow}
          icon="info"
          label={props.labels.dataCenterValue(props.dataCenter)}
          subtitle={props.labels.dataCenter}
        />
      </section>
    </Show>
    <section class={styles.section}>
      <Show when={props.capabilities.addContact}>
        <ProfileInfoRow
          renderInfoRow={props.renderInfoRow}
          class={styles.dedicatedAction}
          icon="adduser"
          label={props.labels.addContact}
          onActivate={props.controller.addContact}
        />
      </Show>
      <For each={[
        {
          section: ProfileDialogSection.posts,
          icon: 'story',
          label: () => props.labels.posts,
          subtitle: (item) => item.count
        },
        {
          section: ProfileDialogSection.sharedMedia,
          icon: 'image',
          label: () => props.labels.sharedMedia,
          subtitle: (item) => props.labels.itemsCount(item.count)
        },
        {
          section: ProfileDialogSection.commonGroups,
          icon: 'group',
          label: (item) => props.labels.commonGroups(item.count)
        }
      ]}>{(definition) => {
        const item = () => entry(definition.section);
        return (<Show when={item()?.visible}>
          <ProfileInfoRow
            renderInfoRow={props.renderInfoRow}
            class={styles.sectionRow}
            icon={definition.icon}
            label={definition.label(item())}
            subtitle={definition.subtitle?.(item())}
            trailingIcon="next"
            onActivate={() => props.controller.openSection(definition.section)}
          />
        </Show>);
      }}</For>
    </section>
    <Show when={props.capabilities.block || props.capabilities.unblock}>
      <section class={styles.section}>
        <ProfileInfoRow
          renderInfoRow={props.renderInfoRow}
          class={styles.dangerAction}
          icon={props.capabilities.block ? 'lock' : 'lockoff'}
          label={props.capabilities.block ? props.labels.block : props.labels.unblock}
          onActivate={props.capabilities.block ? props.controller.block : props.controller.unblock}
        />
      </section>
    </Show>
  </Show>);
}
