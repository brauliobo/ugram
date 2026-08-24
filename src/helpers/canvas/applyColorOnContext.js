// a leaf module so that workers can use it too (@lib/lottie/lottiePlayer pulls
// in a main-thread-only import chain)
export const lottieColorToString = (color) => typeof (color) === 'string' ? color : `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
export default function applyColorOnContext(context, color, x, y, width, height) {
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = lottieColorToString(color);
    context.fillRect(x, y, width, height);
    context.globalCompositeOperation = 'source-over';
}
// draw a decoded frame at the origin, then overlay the tint across the whole canvas when a color is set.
// shared by the lottie worker's paintStaged and the emoji compositor's sticker path (paintSticker).
export function paintFrameTinted(context, frame, color) {
    context.drawImage(frame, 0, 0);
    if (color) {
        applyColorOnContext(context, color, 0, 0, context.canvas.width, context.canvas.height);
    }
}
