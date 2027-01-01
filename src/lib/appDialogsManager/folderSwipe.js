import {cancelContextMenuOpening} from '@helpers/dom/attachContextMenuListener';
import {TAB_SWIPE_DISTANCE} from '@helpers/dom/handleTabSwipe';
import isSwipingBackSafari from '@helpers/dom/isSwipingBackSafari';
import I18n from '@lib/langPack';
import {foldersSource} from '@stores/folders';

export default function bindFolderSwipe(manager) {
  const {container} = manager.folders;
  let drag;
  const preventTap = (event) => event.preventDefault();

  container.addEventListener('pointerdown', (event) => {
    if(event.pointerType !== 'touch' || !event.isPrimary || manager.forumTab || isSwipingBackSafari(event) ||
      event.target.closest('.progress-line, .pin-handle') || container.classList.contains('animating')) return;
    const {selectedFolderIndex, folderItems} = foldersSource.getSnapshot();
    if(selectedFolderIndex < 0 || folderItems.length < 2) return;
    drag = {start: event, index: selectedFolderIndex, current: container.children[selectedFolderIndex]};
  });

  container.addEventListener('pointermove', (event) => {
    if(event.pointerId !== drag?.start.pointerId) return;
    const {start, current, index} = drag;
    const dx = event.clientX - start.clientX;
    if(!drag.horizontal) {
      if(Math.abs(event.clientY - start.clientY) > Math.abs(dx)) {
        drag = undefined;
        return;
      }
      if(!dx) return;
      drag.horizontal = true;
    }
    const direction = Math.sign(dx);
    const target = index + direction * (I18n.getIsRTL() ? 1 : -1);
    if(target !== drag.target) {
      if(drag.next) resetPreview(drag.next);
      drag.target = target;
      drag.direction = direction;
      const item = direction && foldersSource.getSnapshot().folderItems[target];
      const view = item && manager.ensureFolderView(item.id);
      drag.next = view?.scrollable.container;
      if(view) {
        container.addEventListener('touchend', preventTap, {once: true, passive: false});
        drag.next.style.display = 'block';
        drag.next.style.transition = 'none';
        if(!view.loadedDialogsAtLeastOnce) view.onChatsScroll();
      }
    }
    current.style.transition = 'none';
    current.style.transform = drag.next ? `translateX(${dx}px)` : '';
    if(drag.next) drag.next.style.transform = `translateX(calc(${dx}px - ${direction * 100}%))`;
  });

  async function finish(event) {
    if(event.pointerId !== drag?.start.pointerId) return;
    const {start, current, next, target, direction, horizontal} = drag;
    drag = undefined;
    if(!horizontal) return;
    if(event.type === 'pointercancel') container.removeEventListener('touchend', preventTap);
    current.style.transition = '';
    if(!next) return;
    next.style.transition = '';
    const dx = event.clientX - start.clientX;
    if(event.type === 'pointerup' && dx * direction > TAB_SWIPE_DISTANCE) {
      cancelContextMenuOpening();
      await foldersSource.getSnapshot().onClick(target);
      if(next.classList.contains('active')) {
        resetPreview(next);
        if(!current.classList.contains('active')) current.style.transform = '';
        return;
      }
    }
    current.style.transform = '';
    next.style.transform = `translateX(${direction * -100}%)`;
    await Promise.allSettled(next.getAnimations().map((animation) => animation.finished));
    if(drag?.next !== next) resetPreview(next);
  }

  container.addEventListener('pointerup', finish);
  container.addEventListener('pointercancel', finish);
}

function resetPreview(next) {
  next.style.display = next.style.transform = next.style.transition = '';
}
