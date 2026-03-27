import { useMemo, useRef, useState } from "react";
import Webcam from "react-webcam";

interface CaptureSequencePanelProps {
  title: string;
  description: string;
  challenge: string;
  busy?: boolean;
  onCapture: (frames: string[]) => Promise<void>;
}

const videoConstraints = {
  width: 480,
  height: 360,
  facingMode: "user",
};

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export default function CaptureSequencePanel({
  title,
  description,
  challenge,
  busy = false,
  onCapture,
}: CaptureSequencePanelProps) {
  const webcamRef = useRef<Webcam | null>(null);
  const [capturedFrames, setCapturedFrames] = useState<string[]>([]);
  const [localBusy, setLocalBusy] = useState(false);

  const isBusy = busy || localBusy;
  const preview = useMemo(() => capturedFrames.slice(-4), [capturedFrames]);

  async function captureSequence() {
    if (!webcamRef.current) {
      return;
    }

    setLocalBusy(true);
    try {
      const frames: string[] = [];
      for (let index = 0; index < 4; index += 1) {
        const frame = webcamRef.current.getScreenshot();
        if (frame) {
          frames.push(frame);
        }
        setCapturedFrames([...frames]);
        await delay(350);
      }

      if (frames.length < 3) {
        throw new Error("Need at least three frames from the camera.");
      }

      await onCapture(frames);
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <div className="rounded-[2rem] border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl text-slate-950">{title}</h3>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>
        <div className="rounded-full bg-accent px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-white">
          {challenge}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="overflow-hidden rounded-[1.6rem] border border-slate-200 bg-slate-950">
          <Webcam
            ref={webcamRef}
            audio={false}
            mirrored
            screenshotFormat="image/jpeg"
            videoConstraints={videoConstraints}
            className="min-h-[280px] w-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-between rounded-[1.6rem] border border-slate-200 bg-slate-50 p-4">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Live guidance</p>
            <p className="mt-2 text-sm text-slate-700">
              Keep your face centered, stay within good lighting, and perform the challenge naturally while the app captures four frames.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {preview.map((frame, index) => (
                <img key={`${frame.slice(-12)}-${index}`} src={frame} alt={`Captured preview ${index + 1}`} className="h-20 w-full rounded-2xl object-cover" />
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void captureSequence()}
            disabled={isBusy}
            className="mt-4 rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-accent disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {isBusy ? "Capturing..." : "Capture sequence"}
          </button>
        </div>
      </div>
    </div>
  );
}
