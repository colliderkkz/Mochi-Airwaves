let stream,
  recorder,
  generation = 0;
export function finishRecording() {
  if (recorder?.state === "recording") recorder.stop();
  return Boolean(stream);
}
export function cancelRecording() {
  generation++;
  if (recorder?.state === "recording") {
    recorder.onstop = null;
    recorder.stop();
  }
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
export async function record(done, error) {
  if (recorder?.state === "recording") {
    recorder.stop();
    return false;
  }
  const version = ++generation;
  const acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (version !== generation) {
    acquired.getTracks().forEach((t) => t.stop());
    return null;
  }
  stream = acquired;
  try {
    recorder = new MediaRecorder(stream);
  } catch (err) {
    cancelRecording();
    throw err;
  }
  const parts = [],
    r = recorder;
  r.ondataavailable = (e) => parts.push(e.data);
  const timeout = setTimeout(() => {
    if (r.state === "recording") r.stop();
  }, 89000);
  r.onstop = async () => {
    clearTimeout(timeout);
    acquired.getTracks().forEach((t) => t.stop());
    if (stream === acquired) stream = null;
    const ctx = new AudioContext({ sampleRate: 16000 });
    try {
      const audio = await ctx.decodeAudioData(
          await new Blob(parts).arrayBuffer(),
        ),
        samples = audio.getChannelData(0);
      const bytes = new ArrayBuffer(44 + samples.length * 2),
        view = new DataView(bytes),
        txt = (at, s) =>
          [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
      txt(0, "RIFF");
      view.setUint32(4, bytes.byteLength - 8, true);
      txt(8, "WAVE");
      txt(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, audio.sampleRate, true);
      view.setUint32(28, audio.sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      txt(36, "data");
      view.setUint32(40, samples.length * 2, true);
      samples.forEach((s, i) =>
        view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true),
      );
      if (version === generation)
        done(new File([bytes], "voice.wav", { type: "audio/wav" }));
    } catch (e) {
      if (version === generation) error(e);
    } finally {
      await ctx.close();
    }
  };
  r.start();
  return true;
}
