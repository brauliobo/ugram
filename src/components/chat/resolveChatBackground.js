import backend from '@backend';

export default function resolveChatBackground(fullPeer, accountThemes) {
  if(!fullPeer) return {};
  let wallPaper = fullPeer.wallpaper;
  const emoticon = backend.model.peer.chatThemeEmoji(fullPeer) || fullPeer.theme?.emoticon || wallPaper?.settings?.emoticon;
  const theme = emoticon && accountThemes?.themes?.find((candidate) => candidate.emoticon === emoticon);
  if(theme) wallPaper = undefined;
  return {theme, wallPaper};
}
