// Live amplitude tap used by the recording UI to draw the in-progress waveform.
// Independent of VoiceWaveformAnalyser (which produces the 63-byte payload sent
// with the message): this one emits a steady stream of unprocessed peaks at a
// fixed window, so the UI can scroll bars without the iOS-style log compression
// the message waveform applies.
const BUFFER_LENGTH = 2048; // ~43ms at 48kHz
export default class LiveWaveformAnalyser {
    constructor(sourceNode) {
        this.finished = false;
        this.paused = false;
        this.onpeak = () => { };
        this.onAudioProcess = (e) => {
            if (this.finished || this.paused)
                return;
            const channel = e.inputBuffer.getChannelData(0);
            let peak = 0;
            for (let i = 0; i < channel.length; ++i) {
                const v = Math.abs(channel[i]);
                if (v > peak)
                    peak = v;
            }
            this.onpeak(peak);
        };
        this.sourceNode = sourceNode;
        const ctx = sourceNode.context;
        this.scriptProcessor = ctx.createScriptProcessor(BUFFER_LENGTH, 1, 1);
        this.scriptProcessor.onaudioprocess = this.onAudioProcess;
        sourceNode.connect(this.scriptProcessor);
        this.scriptProcessor.connect(ctx.destination);
    }
    setPaused(paused) {
        this.paused = paused;
    }
    destroy() {
        if (this.finished)
            return;
        this.finished = true;
        try {
            this.sourceNode.disconnect(this.scriptProcessor);
        }
        catch (e) { }
        this.scriptProcessor.disconnect();
        this.scriptProcessor.onaudioprocess = null;
    }
}
