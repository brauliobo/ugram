import backend from '@backend';
import {toastNew} from '@components/toast';
import {DIALOG_LIST_ROW_HEIGHT} from '@config/dialogList';
import '@components/autonomousDialogList/pinReorder.scss';

export function bindPinReorder(list, folderId, saved) {
  let drag;
  let saving = false;

  async function move(row, offset) {
    if(!offset || saving) return;
    saving = true;
    try {
      const peerId = (saved ? row.dataset.threadId : row.dataset.peerId).toPeerId();
      await backend.dialogs.movePin({folderId, peerId, offset});
    } catch{
      toastNew({langPackKey: 'Error.AnError'});
    } finally {
      saving = false;
    }
  }

  list.addEventListener('keydown', (event) => {
    if(!event.target.closest('.pin-handle') || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    void move(event.target.closest('.chatlist-chat'), event.key === 'ArrowUp' ? -1 : 1);
  });
  list.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.pin-handle');
    if(!handle || event.button || drag || saving) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    drag = {row: handle.closest('.chatlist-chat'), id: event.pointerId, start: event.clientY};
    drag.row.classList.add('moving-pin');
  });
  list.addEventListener('pointermove', (event) => {
    if(drag && event.pointerId === drag.id) drag.row.style.translate = '0 ' + (event.clientY - drag.start) + 'px';
  });
  list.addEventListener('pointerup', (event) => {
    if(!drag || event.pointerId !== drag.id) return;
    const offset = Math.round((event.clientY - drag.start) / DIALOG_LIST_ROW_HEIGHT);
    void move(drag.row, offset);
  });
  list.addEventListener('lostpointercapture', (event) => {
    if(!drag || event.pointerId !== drag.id) return;
    drag.row.classList.remove('moving-pin');
    drag.row.style.translate = '';
    drag = undefined;
  });
  list.addEventListener('click', (event) => {
    if(event.target.closest('.pin-handle')) event.preventDefault();
  });
}
