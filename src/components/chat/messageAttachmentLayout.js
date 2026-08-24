export function placeMessageAttachment({messageDiv, attachment, invertMedia}) {
  if(invertMedia) {
    messageDiv.after(attachment);
  } else {
    messageDiv.before(attachment);
  }
}

export function finalizeMessageAttachment({messageDiv, attachment, invertMedia}) {
  attachment.classList.add(invertMedia ? 'no-brt' : 'no-brb');
  messageDiv.classList.add(invertMedia ? 'mb-shorter' : 'mt-shorter');
}
