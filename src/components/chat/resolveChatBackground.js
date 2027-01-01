import backend from '@backend';

export default function resolveChatBackground(fullPeer, accountThemes) {
  if(!fullPeer) return {};
  let wallPaper = fullPeer.wallpaper;
  const emoticon = backend.model.peer.chatThemeEmoji(fullPeer) || wallPaper?.settings?.emoticon;
  const theme = backend.model.wallpaper.giftTheme(fullPeer.theme) || fullPeer.appearanceTheme ||
    (emoticon && accountThemes?.themes?.find((candidate) => candidate.emoticon === emoticon));
  if(theme && wallPaper?.settings?.emoticon) wallPaper = undefined;
  return {theme, wallPaper};
}
