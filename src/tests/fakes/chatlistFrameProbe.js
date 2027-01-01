export function installChatlistFrameProbe() {
  const probe = window.__chatlistProbe = {
    stages: [],
    moves: [],
    jumps: [],
    blankFrames: 0,
    skeletons: 0
  };
  let previous = new Map();
  const tick = () => {
    const shell = document.getElementById('ugram-cold-shell');
    const root = shell || document.getElementById('chatlist-container');
    const stage = shell ? 'snapshot' : 'live';
    const current = new Map();
    let first;
    let skeleton = false;
    for(const row of root?.querySelectorAll('.chatlist-chat, .ugram-cold-row, .loading-dialog-skeleton') || []) {
      const {top, bottom, height, width} = row.getBoundingClientRect();
      if(!height || !width || bottom <= 0 || top >= innerHeight) continue;
      if(row.classList.contains('loading-dialog-skeleton')) {
        skeleton = true;
        continue;
      }
      const id = row.dataset.peerId || row.dataset.coldPeerId;
      const moving = row.getAnimations().some((animation) =>
        animation.effect.getKeyframes().some((frame) => frame.transform)
      );
      if(moving && !previous.get(id)?.moving) probe.moves.push(id);
      const last = previous.get(id);
      if(last && !moving && !last.moving && Math.abs(top - last.top) > height / 2) {
        probe.jumps.push({stage, id, from: last.top, to: top});
      }
      current.set(id, {top, moving});
      if(!first || top < first.top) first = {id, top};
    }
    if(first && probe.stages.at(-1) !== stage) probe.stages.push(stage);
    if(probe.stages.length && !first) probe.blankFrames++;
    if(probe.stages.length && skeleton) probe.skeletons++;
    probe.settledFirst = [...current.values()].some((row) => row.moving) ? undefined : first?.id;
    previous = current;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
