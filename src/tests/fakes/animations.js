/** jsdom lacks the Web Animations API; report no running animations and stub animate(). */
export function installAnimations() {
  if(!Element.prototype.getAnimations) {
    Element.prototype.getAnimations = () => [];
  }
  if(!Element.prototype.animate) {
    Element.prototype.animate = function() {
      let anim;
      const finished = Promise.resolve().then(() => anim);
      anim = {
        finished,
        effect: {getComputedTiming: () => ({progress: null})},
        cancel() {},
        finish() {},
        play() {},
        pause() {}
      };
      return anim;
    };
  }
}
