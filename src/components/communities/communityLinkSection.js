import Button from '@components/buttonTsx';
import {CommunityDialogList} from '@components/communities/communityPeerDialogList';
import Row from '@components/rowTsx';
import Section from '@components/section';
import {observeSolidCompatibility, registerSolidCompatibilityCleanup} from '@lib/solidjs/compatibilityBoundary';
import {i18n} from '@lib/langPack';

function read(value) {
  return typeof value === 'function' ? value() : value;
}

function resolveCommunity(props) {
  const linkedCommunityId = read(props.linkedCommunityId);
  return read(props.communities)?.find((community) => community.id.toChatId() === linkedCommunityId);
}

function renderSection(props) {
  const linkedCommunityId = read(props.linkedCommunityId);
  const community = resolveCommunity(props);
  const hide = props.hideWhenLinkedCommunityMissing && linkedCommunityId && !community;
  const children = [];
  if(linkedCommunityId) {
    if(community) {
      children.push(CommunityDialogList({
        communities: [community],
        middleware: props.middleware,
        onClick: () => props.onOpenCommunity?.(linkedCommunityId),
        class: props.class
      }));
    }
    children.push(Button({
      class: 'btn-primary btn-transparent danger',
        icon: 'delete',
        text: props.removeText,
        onClick: () => props.onRemove?.(linkedCommunityId)
      }));
  }
  else {
    const row = Row({
      clickable: props.onAdd,
      role: 'button',
      tabIndex: 0,
      children: () => {
        Row.Icon({icon: props.addIcon});
        Row.Title({children: i18n(props.addText)});
      }
    });
    children.push(row);
  }
  const section = Section({
    caption: props.hideCaptionWhenLinked && props.linkedCommunityId ? undefined : props.caption,
    children
  });
  section.classList.toggle('hide', !!hide);
  return section;
}

export default function CommunityLinkSection(props = {}) {
  const sourceProps = props;
  let currentProps = props;
  const section = renderSection(currentProps);
  const update = (nextProps) => {
    if(nextProps) currentProps = {...currentProps, ...nextProps};
    const nextSection = renderSection(currentProps);
    section.className = nextSection.className;
    section.replaceChildren(...nextSection.childNodes);
    section.classList.toggle('hide', nextSection.classList.contains('hide'));
  };
  let observingInitialState = true;
  const observerDispose = observeSolidCompatibility(
    () => [sourceProps.linkedCommunityId, sourceProps.communities],
    () => {
      if(observingInitialState) return;
      update();
    },
    sourceProps.middleware?.onClean
  );
  observingInitialState = false;
  section.update = update;
  section.dispose = () => {
    observerDispose();
    section.replaceChildren();
  };
  registerSolidCompatibilityCleanup(section.dispose);
  if(props.ref) props.ref(section);
  return section;
}
