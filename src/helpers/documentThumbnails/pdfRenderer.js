import {createThumbnailCanvas, drawImageCoverToDataUrl} from '@helpers/documentThumbnails/canvasUtils';

let pdfjsLibPromise = null;

async function loadPdfJs() {
  if(!pdfjsLibPromise) {
    pdfjsLibPromise = (async() => {
      const pdfjs = await import('pdfjs-dist');
      if(pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
        try {
          const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
          if(workerUrlMod?.default) {
            pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
          }
        } catch(_err) {
          // Worker URL import unavailable (e.g. test environment); pdfjs falls back
        }
      }
      return pdfjs;
    })();
  }
  return pdfjsLibPromise;
}

export async function renderPdfFirstPageThumbnail(uint8, size = 108) {
  if(!uint8 || !uint8.length || typeof document === 'undefined') {
    return null;
  }

  let pdf = null;
  try {
    const pdfjs = await loadPdfJs();
    const loadingTask = pdfjs.getDocument({
      data: uint8,
      useSystemFonts: true,
      isEvalSupported: false,
      verbosity: 0
    });
    pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({scale: 1});
    if(!baseViewport.width || !baseViewport.height) {
      return null;
    }

    const scale = Math.min(2, Math.max(size / baseViewport.width, size / baseViewport.height));
    const viewport = page.getViewport({scale});
    const renderCanvas = createThumbnailCanvas(viewport.width, viewport.height);
    if(!renderCanvas) {
      return null;
    }
    const ctx = renderCanvas.getContext('2d');
    if(!ctx) {
      return null;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, renderCanvas.width, renderCanvas.height);

    await page.render({
      canvasContext: ctx,
      viewport
    }).promise;

    page.cleanup?.();
    return drawImageCoverToDataUrl(
      renderCanvas,
      renderCanvas.width,
      renderCanvas.height,
      size,
      {align: 'top', fillBg: '#ffffff'}
    );
  } catch(_err) {
    return null;
  } finally {
    try {
      await pdf?.destroy?.();
    } catch(_err) {}
  }
}
