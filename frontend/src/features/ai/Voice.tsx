import { useEffect, useRef, useState } from "react";
import { B, Select } from "../../components/ui";
import type { Inputs } from "./types";
interface Speech {
  lang: string;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: () => void;
}
type SpeechConstructor = new () => Speech;
import { live } from "../../services/api";
export function Voice({
  inputs,
  set,
}: {
  inputs: Inputs;
  set: (v: Inputs) => void;
}) {
  const [recording, R] = useState(false),
    [url, U] = useState(""),
    [seconds, T] = useState(0),
    [error, E] = useState(""),
    [recognize, C] = useState(false),
    [waiting, W] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    stop = useRef(() => {}),
    token = useRef(0),
    audio = useRef("");
  const w = window as Window & {
    SpeechRecognition?: SpeechConstructor;
    webkitSpeechRecognition?: SpeechConstructor;
  };
  const SpeechAPI = w.SpeechRecognition || w.webkitSpeechRecognition;
  useEffect(
    () => () => {
      token.current++;
      stop.current();
      URL.revokeObjectURL(audio.current);
    },
    [],
  );
  function cancel() {
    token.current++;
    stop.current();
    R(false);
    W(false);
    URL.revokeObjectURL(audio.current);
    U("");
    T(0);
    set({ transcript: "" });
  }
  async function start() {
    const current = ++token.current;
    W(true);
    E("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (current !== token.current) {
        release();
        return;
      }
      stop.current = release;
      const recorder = new MediaRecorder(stream),
        chunks: Blob[] = [];
      const ctx = new AudioContext(),
        meter = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(meter);
      const data = new Uint8Array(512);
      meter.fftSize = 512;
      let frame = 0,
        clock = 0,
        speech: Speech | undefined;
      function draw() {
        const c = canvas.current?.getContext("2d");
        if (!c) return;
        meter.getByteTimeDomainData(data);
        c.clearRect(0, 0, 512, 90);
        c.strokeStyle = getComputedStyle(c.canvas).getPropertyValue("--purple");
        c.lineWidth = 2;
        c.beginPath();
        data.forEach((v, n) => c.lineTo(n, 45 + (v - 128) * 1.2));
        c.stroke();
        frame = requestAnimationFrame(draw);
      }
      function cleanup() {
        clearInterval(clock);
        cancelAnimationFrame(frame);
        release();
        if (ctx.state !== "closed") void ctx.close();
        speech?.stop();
        speech = undefined;
      }
      stop.current = () => {
        if (recorder.state !== "inactive") recorder.stop();
        cleanup();
      };
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        if (current !== token.current) return;
        cleanup();
        URL.revokeObjectURL(audio.current);
        audio.current = URL.createObjectURL(
          new Blob(chunks, { type: recorder.mimeType }),
        );
        U(audio.current);
        R(false);
      };
      recorder.onerror = () => {
        stop.current();
        E("Recording interrupted. Enter the transcript manually.");
      };
      recorder.start();
      R(true);
      T(0);
      draw();
      clock = window.setInterval(() => T((t) => t + 1), 1000);
      if (recognize && SpeechAPI)
        try {
          speech = new SpeechAPI();
          speech.continuous = true;
          speech.lang = inputs.language || "en-IN";
          speech.onresult = (e) => {
            if (current === token.current)
              set({
                transcript: Array.from(e.results, (x) => x[0].transcript).join(
                  " ",
                ),
              });
          };
          speech.onerror = () => {
            if (current === token.current)
              E("Speech recognition unavailable. Type your transcript below.");
          };
          speech.start();
        } catch {
          E("Type your transcript below.");
        }
    } catch {
      if (current === token.current) {
        stop.current();
        R(false);
        E(
          "Microphone unavailable or permission denied. Type a transcript instead.",
        );
      }
    } finally {
      if (current === token.current) W(false);
    }
  }
  return (
    <div className="stack">
      <label>
        Language
        <Select
          value={inputs.language || "en-IN"}
          options={[
            { id: "en-IN", name: "English" },
            { id: "bn-IN", name: "বাংলা · Bengali" },
            { id: "hi-IN", name: "हिन्दी · Hindi" },
          ]}
          set={(language) => {
            if (recording || waiting) {
              E("Stop recording before changing language.");
              return;
            }
            set({ language });
          }}
        />
      </label>
      <small>
        Only reviewed text enters the report. Leaving Voice stops capture and
        discards playback.{" "}
        {SpeechAPI
          ? "Optional browser recognition may send audio to the browser provider and may miss words."
          : "This browser requires manual transcription."}
      </small>
      {SpeechAPI && (
        <label className="row">
          <input
            type="checkbox"
            checked={recognize}
            disabled={recording}
            onChange={(e) => C(e.target.checked)}
          />
          Enable browser speech recognition
        </label>
      )}
      <canvas
        hidden={!recording}
        ref={canvas}
        width="512"
        height="90"
        aria-label="Live microphone waveform"
      />
      <div className="row">
        <B
          type="button"
          disabled={waiting}
          onClick={() => (recording ? stop.current() : start())}
        >
          {waiting
            ? "Requesting microphone…"
            : recording
              ? "Stop recording"
              : "Start recording"}
        </B>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        {(recording || waiting || url) && (
          <B type="button" variant="outline" onClick={cancel}>
            Cancel recording
          </B>
        )}
      </div>
      {url && <audio controls src={url} />}
      {error && <p role="alert">{error}</p>}
      <label>
        Editable transcript
        <textarea
          value={inputs.transcript || ""}
          onChange={(e) => set({ transcript: e.target.value })}
        />
      </label>
      {!live && (
        <B
          type="button"
          variant="outline"
          onClick={() =>
            set({
              transcript:
                inputs.language === "bn-IN"
                  ? "কম্পিউটারের USB পোর্ট কাজ করছে না।"
                  : inputs.language === "hi-IN"
                    ? "कंप्यूटर का USB पोर्ट काम नहीं कर रहा है।"
                    : "The computer USB port is not working.",
            })
          }
        >
          Load sample transcript
        </B>
      )}
    </div>
  );
}
