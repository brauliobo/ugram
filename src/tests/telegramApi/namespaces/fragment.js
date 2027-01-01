export default {
  'fragment.getCollectibleInfo'({collectible}, {world, error}) {
    const key = collectible._ === 'inputCollectibleUsername' ?
      collectible.username.toLowerCase() :
      collectible.phone.replace(/\D/g, '');
    const info = world.collectibles?.get(key);
    if(!info) {
      throw error('COLLECTIBLE_NOT_FOUND');
    }
    return {_: 'fragment.collectibleInfo', ...info};
  }
};
