export const CHAT_INPUT_PLATE_CLASS = 'chat-input-plate';

function appendSlot(slot, value) {
  if(value === undefined || value === null || value === false) {
    return;
  }

  if(Array.isArray(value)) {
    value.forEach((child) => appendSlot(slot, child));
    return;
  }

  slot.append(value instanceof Node ? value : document.createTextNode(String(value)));
}

export default function createChatInputPlate({left, center, right, class: className = ''} = {}) {
  const plate = document.createElement('div');
  plate.className = `${CHAT_INPUT_PLATE_CLASS} rows-wrapper-row${className ? ` ${className}` : ''}`;

  const leftSlot = document.createElement('div');
  leftSlot.className = `${CHAT_INPUT_PLATE_CLASS}-side`;
  appendSlot(leftSlot, left);

  const centerSlot = document.createElement('div');
  centerSlot.className = `${CHAT_INPUT_PLATE_CLASS}-center`;
  appendSlot(centerSlot, center);

  const rightSlot = document.createElement('div');
  rightSlot.className = `${CHAT_INPUT_PLATE_CLASS}-side`;
  appendSlot(rightSlot, right);

  plate.append(leftSlot, centerSlot, rightSlot);
  return plate;
}
