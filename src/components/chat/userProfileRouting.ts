export type InConversationUserProfileOptions = {
  peerId: PeerId,
  isMobile: boolean,
  isPeerIdentity: boolean,
  openProfile?: (peerId: PeerId) => void
};

export function openInConversationUserProfile(peerId: PeerId) {
  void import('@components/autonomousDialogList/userProfilePopup').then(({openDialogUserProfile}) => {
    openDialogUserProfile(peerId);
  });
}

export function tryOpenInConversationUserProfile({
  peerId,
  isMobile,
  isPeerIdentity,
  openProfile = openInConversationUserProfile
}: InConversationUserProfileOptions) {
  if(isMobile || !isPeerIdentity || !peerId.isUser()) {
    return false;
  }

  openProfile(peerId);
  return true;
}
