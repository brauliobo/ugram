const COLORS = ['#FF8724', '#CD89D0', '#1E9AFF', '#56CE6B', '#E8BC2C'];
const GRAVITY = 800;
const AIR_RESISTANCE = 0.98;

function createParticle(x, y, vx, vy, size) {
  return {
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    flickerFrequency: 0.05 + Math.random() * 0.1,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.3,
    shape: Math.random() > 0.5 ? 'circle' : 'pill',
    size: size + Math.random() * size,
    vx,
    vy,
    x,
    y
  };
}

function drawParticle(context, particle, frameCount) {
  const {color, flickerFrequency, rotation, shape, size, x, y} = particle;
  const opacity = 0.7 + 0.3 * Math.abs(Math.sin(frameCount * flickerFrequency));
  context.save();
  context.translate(x, y);
  context.rotate(rotation);
  context.globalAlpha = opacity;
  context.fillStyle = color;
  context.beginPath();
  if(shape === 'circle') {
    context.arc(0, 0, size / 2, 0, Math.PI * 2);
  } else {
    const width = size * 0.5;
    const height = size * 1.5;
    const radius = width / 2;
    context.moveTo(-width / 2, -height / 2 + radius);
    context.arcTo(-width / 2, -height / 2, 0, -height / 2, radius);
    context.arcTo(width / 2, -height / 2, width / 2, -height / 2 + radius, radius);
    context.lineTo(width / 2, height / 2 - radius);
    context.arcTo(width / 2, height / 2, 0, height / 2, radius);
    context.arcTo(-width / 2, height / 2, -width / 2, height / 2 - radius, radius);
    context.closePath();
  }
  context.fill();
  context.restore();
}

export function createConfettiController(options) {
  const context = options.canvas.getContext('2d');
  const particles = [];
  const requestFrame = options.requestFrame || requestAnimationFrame;
  const cancelFrame = options.cancelFrame || cancelAnimationFrame;
  let animationId;
  let disposed = false;
  let frameCount = 0;
  let height = 0;
  let lastTime = 0;
  let width = 0;

  function resizeCanvas() {
    const bounds = options.getBounds();
    const dpr = options.devicePixelRatio?.() || window.devicePixelRatio || 1;
    width = bounds.width;
    height = bounds.height;
    options.canvas.width = width * dpr;
    options.canvas.height = height * dpr;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.scale(dpr, dpr);
  }

  function animate(currentTime) {
    if(disposed) return;
    if(lastTime === 0) lastTime = currentTime;
    const delta = (currentTime - lastTime) / 1000;
    lastTime = currentTime;
    frameCount++;
    context.clearRect(0, 0, width, height);
    for(let index = particles.length - 1; index >= 0; index--) {
      const particle = particles[index];
      particle.vy += GRAVITY * delta;
      particle.vx *= AIR_RESISTANCE;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.rotation += particle.rotationSpeed;
      if(particle.y > height + 50) {
        particles.splice(index, 1);
      } else {
        drawParticle(context, particle, frameCount);
      }
    }
    if(particles.length) {
      animationId = requestFrame(animate);
    } else {
      animationId = undefined;
      options.onEnd?.();
    }
  }

  function create(createOptions) {
    if(disposed) return () => {};
    resizeCanvas();
    if(createOptions.mode === 'poppers') {
      const {count = 100, size = 6, speedScale = 1} = createOptions;
      const spawnY = height / 2;
      for(let index = 0; index < count / 2; index++) {
        const leftAngle = -Math.PI / 4 + (Math.random() - 0.5) * Math.PI / 3;
        const leftSpeed = (500 + Math.random() * 400) * speedScale;
        particles.push(createParticle(-10, spawnY + (Math.random() - 0.5) * 50, Math.cos(leftAngle) * leftSpeed, Math.sin(leftAngle) * leftSpeed, size));
        const rightAngle = -Math.PI * 3 / 4 + (Math.random() - 0.5) * Math.PI / 3;
        const rightSpeed = (500 + Math.random() * 400) * speedScale;
        particles.push(createParticle(width + 10, spawnY + (Math.random() - 0.5) * 50, Math.cos(rightAngle) * rightSpeed, Math.sin(rightAngle) * rightSpeed, size));
      }
    }
    if(animationId === undefined) {
      lastTime = 0;
      animationId = requestFrame(animate);
    }
    return clear;
  }

  function clear() {
    particles.length = 0;
    if(animationId !== undefined) cancelFrame(animationId);
    animationId = undefined;
    context.clearRect(0, 0, width, height);
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    clear();
  }

  return {create, dispose};
}
