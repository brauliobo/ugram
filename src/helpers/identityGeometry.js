let canvasContext;

export function calculateOpticalGlyphOffset(metrics) {
  const inkCenterX = (metrics.actualBoundingBoxRight - metrics.actualBoundingBoxLeft) / 2;
  const advanceCenterX = metrics.width / 2;
  const fontCenterY = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  const inkCenterY = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;

  return {
    x: advanceCenterX - inkCenterX,
    y: inkCenterY - fontCenterY
  };
}

function getCanvasContext() {
  if(typeof CanvasRenderingContext2D === 'undefined') return;
  if(!canvasContext) {
    canvasContext = document.createElement('canvas').getContext('2d');
  }
  return canvasContext;
}

function getCanvasFont(style) {
  return [
    style.fontStyle,
    style.fontVariant,
    style.fontWeight,
    style.fontStretch,
    style.fontSize,
    style.fontFamily
  ].filter(Boolean).join(' ');
}

export function opticallyCenterGlyph(element) {
  const text = element.textContent;
  if(!text) return;

  const context = getCanvasContext();
  if(!context) return;

  const style = getComputedStyle(element);
  context.font = getCanvasFont(style);
  const metrics = context.measureText(text);
  if(metrics.fontBoundingBoxAscent === undefined || metrics.fontBoundingBoxDescent === undefined) return;

  const offset = calculateOpticalGlyphOffset(metrics);
  element.style.setProperty('--identity-optical-inline', `${offset.x}px`);
  element.style.setProperty('--identity-optical-block', `${offset.y}px`);
}

export function createIdentityGlyph(content, optical = false) {
  const element = document.createElement('span');
  element.className = `identity-glyph${optical ? ' identity-glyph--optical' : ''}`;
  element.textContent = content;

  if(optical) {
    requestAnimationFrame(() => opticallyCenterGlyph(element));
    document.fonts?.ready.then(() => opticallyCenterGlyph(element));
  }

  return element;
}
