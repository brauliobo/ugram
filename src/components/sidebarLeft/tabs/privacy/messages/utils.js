import backend from '@backend';

// Note: after saving privacy rules, the cached users are objects instead of being numbers
export const getUserId = (user) => {
    if (user instanceof Object)
        return backend.model.peer.peerId(user)?.toUserId()?.toPeerId(true);
    return user.toPeerId(true);
};
