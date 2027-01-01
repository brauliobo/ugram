/** jsdom lacks the Web Animations API; report no running animations. */
export function installAnimations() {
  if(!Element.prototype.getAnimations) {
    Element.prototype.getAnimations = () => [];
  }
}
