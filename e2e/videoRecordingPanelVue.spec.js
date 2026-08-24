import { expect, test } from './fixtures';
test('mounts and drives the Vue video-recording preview without camera secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountVideoRecordingPanelE2E } = await import(modulePath);
        mountVideoRecordingPanelE2E();
    }, '/src/vue/chat/videoRecordingPanelE2eHarness.js');
    const stage = page.getByTestId('video-recording-panel-e2e');
    const video = stage.locator('.video-recording-preview');
    const ring = stage.locator('.progress-ring__circle');
    await expect(stage).not.toHaveClass(/video-recording-stage--recording/);
    await expect(stage).not.toHaveClass(/video-recording-stage--paused/);
    await page.evaluate(() => window.__videoRecordingPanelVueE2E.start());
    await expect(stage).not.toHaveClass(/video-recording-stage--recording/);
    const videoProperties = await video.evaluate((element) => {
        const video = element;
        return {
            muted: video.muted,
            autoplay: video.autoplay,
            playsInline: video.playsInline,
            hasStream: Boolean(video.srcObject)
        };
    });
    expect(videoProperties).toEqual({ muted: true, autoplay: true, playsInline: true, hasStream: true });
    await page.evaluate(() => window.__videoRecordingPanelVueE2E.reveal());
    await expect(stage).toHaveClass(/video-recording-stage--recording/);
    const initialOffset = await ring.evaluate((element) => element.style.strokeDashoffset);
    await page.evaluate(() => window.__videoRecordingPanelVueE2E.setProgress(.5));
    const halfOffset = await ring.evaluate((element) => element.style.strokeDashoffset);
    expect(halfOffset).not.toBe(initialOffset);
    await page.evaluate(() => window.__videoRecordingPanelVueE2E.pause());
    await expect(stage).toHaveClass(/video-recording-stage--paused/);
    await expect(stage).not.toHaveClass(/video-recording-stage--recording/);
    await page.evaluate(() => window.__videoRecordingPanelVueE2E.setPlaying(true));
    await expect(stage).toHaveClass(/video-recording-stage--playing/);
    await page.evaluate(() => window.__videoRecordingPanelVueE2E.reset());
    await expect(stage).not.toHaveClass(/video-recording-stage--paused/);
    await expect(stage).not.toHaveClass(/video-recording-stage--playing/);
    await page.waitForTimeout(300);
    await expect.poll(() => video.evaluate((element) => Boolean(element.srcObject))).toBe(false);
    expect(runtimeErrors).toEqual([]);
});
