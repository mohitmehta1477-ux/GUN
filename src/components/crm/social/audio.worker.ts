import create from "@ffmpeg/core";
import wasm from "@ffmpeg/core/wasm?url";

export interface Mix {
  source: File;
  track: File | undefined;
  logo: File | undefined;
  subtitles: File | undefined;
  from: number;
  seconds: number;
  ratio: string;
  fit: boolean;
  start: number;
  length: number;
  music: number;
  original: number;
}

function send(data: Blob | number | null) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- dedicated worker posts to its owner
  self.postMessage(data);
}
self.addEventListener("message", (e: MessageEvent<Mix>) => {
  void render(e.data);
});
async function render(m: Mix) {
  try {
    const res = await fetch(wasm);
    if (!res.ok) throw Error();
    const core = await create({ wasmBinary: await res.arrayBuffer() });
    const image = m.source.type.startsWith("image/");
    for (const [name, file] of [
      ["source", m.source],
      ["music", m.track],
      ["logo.png", m.logo],
      ["captions.srt", m.subtitles],
    ] as const)
      if (file) core.FS.writeFile(name, new Uint8Array(await file.arrayBuffer()));
    let mix = false;
    if (!image && m.original > 0) {
      core.setLogger(({ message }) => {
        if (/Stream #0:\d+.*Audio:/.test(message)) mix = true;
      });
      core.exec("-hide_banner", "-i", "source");
      core.setLogger(() => {});
      core.reset();
    }
    const music =
      "[1:a:0]atrim=start=" +
      m.start +
      ":duration=" +
      m.length +
      ",asetpts=PTS-STARTPTS,volume=" +
      m.music / 100 +
      ",apad[bed]";
    const filter = mix
      ? music +
        ";[0:a:0]volume=" +
        m.original / 100 +
        "[voice];[voice][bed]amix=inputs=2:duration=longest:normalize=0[out]"
      : music;
    let vf = image
      ? "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1"
      : "scale=trunc(iw*min(1\\,min(1080/iw\\,1920/ih))/2)*2:trunc(ih*min(1\\,min(1080/iw\\,1920/ih))/2)*2,setsar=1";
    if (["720:1280", "720:900", "720:720", "1280:720"].includes(m.ratio)) {
      vf =
        "scale=" +
        m.ratio +
        ":force_original_aspect_ratio=" +
        (m.fit ? "decrease,pad=" + m.ratio + ":(ow-iw)/2:(oh-ih)/2" : "increase,crop=" + m.ratio) +
        ",setsar=1";
    }
    const next = 1 + Number(!!m.track);
    const filters = [
      m.track ? filter : "",
      m.logo
        ? "[0:v:0]" +
          vf +
          "[base];[" +
          next +
          ":v:0]scale=100:-2[logo];[base][logo]overlay=W-w-12:H-h-12[v]"
        : "",
    ].filter(Boolean);
    core.setProgress(({ progress }) => {
      if (progress > 0 && progress <= 1) send(Math.floor(progress * 99));
    });
    const code = core.exec(
      "-v",
      "error",
      ...(image ? ["-loop", "1", "-framerate", "24"] : []),
      ...(m.from ? ["-ss", String(m.from)] : []),
      "-i",
      "source",
      ...(m.track ? ["-i", "music"] : []),
      ...(m.logo ? ["-i", "logo.png"] : []),
      ...(m.subtitles ? ["-f", "srt", "-i", "captions.srt"] : []),
      ...(filters.length ? ["-filter_complex", filters.join(";")] : []),
      "-map",
      m.logo ? "[v]" : "0:v:0",
      ...(m.logo ? [] : ["-vf", vf]),
      ...(m.track
        ? ["-map", mix ? "[out]" : "[bed]"]
        : mix
          ? ["-map", "0:a:0", "-af", "volume=" + m.original / 100]
          : ["-an"]),
      ...(m.subtitles
        ? ["-map", String(next + Number(!!m.logo)) + ":s:0", "-c:s", "mov_text"]
        : []),
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "22",
      "-pix_fmt",
      "yuv420p",
      "-threads",
      "1",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "48000",
      "-ac",
      "2",
      ...(m.seconds ? ["-t", String(m.seconds)] : []),
      ...(!image && m.track ? ["-shortest"] : []),
      "-movflags",
      "+faststart",
      "mix.mp4",
    );
    if (code !== 0) throw Error();
    const bytes = core.FS.readFile("mix.mp4");
    if (!bytes.length) throw Error();
    send(new Blob([bytes], { type: "video/mp4" }));
  } catch {
    send(null);
  }
}
