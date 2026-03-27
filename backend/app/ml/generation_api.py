"""
ToneAlign FastAPI Server
=========================
REST API wrapper around the MusicGen fine-tuning pipeline.

Endpoints:
  POST /generate       — prompt + tinnitus_hz → WAV audio (after only)
  POST /generate/full  — prompt + tinnitus_hz → JSON with before+after as base64
  GET  /health         — health check + loaded preset info

Start inference on GPU server:
Terminal one:
  ssh -p 60100 daisy@gw.tacc.ust.hk
  cd /ssd/daisy/ddsp-new
  source /ssd/daisy/ddsp-venv/bin/activate
  uvicorn api:app --host 0.0.0.0 --port 8000

Terminal Two:
  ssh -L 8000:localhost:8000 -p 60100 daisy@gw.tacc.ust.hk -N
  

React usage:
  Simple WAV response:
  const res = await fetch('http://localhost:8000/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'calm music for sleeping', tinnitus_hz: 4000 })
  });
  const blob = await res.blob();
  audioElement.src = URL.createObjectURL(blob);

  // Before + after for comparison UI
  const { before_b64, after_b64, preset } = await fetch('/generate/full', {...}).then(r=>r.json());
"""

import base64
import io
from typing import Optional

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from inference import (
    ToneAlignPipeline, NotchLogitsProcessor,
    PRESET_BANDS, DEFAULT_LAMBDA, SAMPLE_RATE, nearest_preset,
)

# ---- App ----

app = FastAPI(
    title="ToneAlign API",
    description="Generates tinnitus-safe ambient music from text prompts using inference-time token steering.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

pipeline: Optional[ToneAlignPipeline] = None


@app.on_event("startup")
async def startup():
    global pipeline
    pipeline = ToneAlignPipeline(table_dir=".")
    print("ToneAlign pipeline ready.")


# ---- Schemas ----

class GenerateRequest(BaseModel):
    prompt: str = Field(
        ...,
        example="calm ambient music for relaxing before sleep",
        description="Text description of the desired music.",
    )
    tinnitus_hz: float = Field(
        default=4000.0, ge=20.0, le=20000.0,
        description="User's tinnitus frequency in Hz. Mapped to nearest preset band.",
    )
    duration_s: float = Field(
        default=30.0, ge=4.0, le=60.0,
        description="Duration of generated audio in seconds.",
    )
    lam: float = Field(
        default=DEFAULT_LAMBDA, ge=0.0, le=6.0,
        description="Token steering strength. 0=off, 1.5=moderate, 3.0=strong (default).",
    )
    seed: Optional[int] = Field(default=None)


MOOD_DESC = {
    "calm":      "calm and peaceful",
    "focused":   "light and meditative",
    "energized": "gentle and uplifting",
    "dreamy":    "soft and dreamy",
}
INSTRUMENT_DESC = {
    "piano":       "piano melody",
    "strings":     "gentle strings melody",
    "ambient-pad": "warm ambient pad",
    "guitar":      "acoustic guitar melody",
    "bells":       "soft bell melody",
}


def _build_prompt(mood: str, instrument: str) -> str:
    m = MOOD_DESC.get(mood, "calm and peaceful")
    i = INSTRUMENT_DESC.get(instrument, "piano melody")
    return f"{m} {i} with soft background, slow tempo, tinnitus relief music"


class TrackRequest(BaseModel):
    """Request for /generate/track and /generate/calming."""
    mood: str = Field(default="calm", description="One of: calm, focused, energized, dreamy")
    instrument: str = Field(default="piano", description="One of: piano, strings, ambient-pad, guitar, bells")
    tinnitus_hz: float = Field(default=4000.0, ge=20.0, le=20000.0)
    duration_s: float = Field(default=30.0, ge=4.0, le=60.0)
    lam: float = Field(default=DEFAULT_LAMBDA, ge=0.0, le=6.0)


def _to_wav_bytes(audio: np.ndarray, sample_rate: int = 32000) -> bytes:
    # stereo: [2, samples] → [samples, 2] for soundfile
    data = audio.T if audio.ndim == 2 else audio
    buf = io.BytesIO()
    sf.write(buf, data, sample_rate, format="WAV", subtype="PCM_16")
    buf.seek(0)
    return buf.read()


# ---- Endpoints ----

@app.get("/health")
async def health():
    return {
        "status":        "ok",
        "model_loaded":  pipeline is not None,
        "preset_bands":  {k: f"{v[0]}–{v[1]} Hz" for k, v in PRESET_BANDS.items()},
    }


@app.post(
    "/generate",
    response_class=Response,
    responses={200: {"content": {"audio/wav": {}}}},
    summary="Generate tinnitus-safe audio (returns WAV binary)",
)
async def generate(req: GenerateRequest):
    """Generate tinnitus-safe audio. Returns the fine-tuned ('after') WAV."""
    try:
        result = pipeline.generate(
            req.prompt,
            tinnitus_hz=req.tinnitus_hz,
            duration_s=req.duration_s,
            lam=req.lam,
            seed=req.seed,
        )
        wav = _to_wav_bytes(result["after"], result["sample_rate"])
        return Response(
            content=wav,
            media_type="audio/wav",
            headers={
                "Content-Disposition": 'inline; filename="tonealign.wav"',
                "X-Notch-Preset": result["preset"],
            },
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post(
    "/generate/full",
    summary="Generate before+after audio (returns JSON with base64 WAV)",
)
async def generate_full(req: GenerateRequest):
    """
    Generate both base MusicGen ('before') and fine-tuned ('after') audio.

    Response:
      {
        "before_b64":   "...",   // base64-encoded WAV
        "after_b64":    "...",   // base64-encoded WAV
        "preset":       "4kHz",
        "notch_band_hz": [3900, 4100],
        "duration_s":   10.0,
        "sample_rate":  32000
      }
    """
    try:
        result = pipeline.generate(
            req.prompt,
            tinnitus_hz=req.tinnitus_hz,
            duration_s=req.duration_s,
            lam=req.lam,
            seed=req.seed,
        )
        sr     = result["sample_rate"]
        preset = result["preset"]

        before_b64 = base64.b64encode(_to_wav_bytes(result["before"], sr)).decode()
        after_b64  = base64.b64encode(_to_wav_bytes(result["after"],  sr)).decode()

        return JSONResponse({
            "before_b64":    before_b64,
            "after_b64":     after_b64,
            "preset":        preset,
            "notch_band_hz": list(PRESET_BANDS[preset]),
            "duration_s":    round(result["after"].shape[-1] / sr, 2),
            "sample_rate":   sr,
        })
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ---- Queue-oriented endpoints ----

def _generate_steered_track(prompt: str, tinnitus_hz: float,
                            duration_s: float, lam: float) -> dict:
    """Generate a single steered track (no 'before'). Faster for queue playback."""
    preset = nearest_preset(tinnitus_hz)
    low, high = PRESET_BANDS[preset]
    max_tokens = int(duration_s * 50)

    processors = []
    if preset in pipeline._tables and lam > 0:
        processors.append(NotchLogitsProcessor(pipeline._tables[preset], lam=lam))

    raw = pipeline._generate_with(prompt, max_tokens, extra_processors=processors)
    audio = pipeline._apply_iir_notch(raw, low, high)

    audio_b64 = base64.b64encode(_to_wav_bytes(audio, SAMPLE_RATE)).decode()
    return {
        "audio_b64":     audio_b64,
        "preset":        preset,
        "notch_band_hz": [low, high],
        "duration_s":    round(audio.shape[-1] / SAMPLE_RATE, 2),
        "sample_rate":   SAMPLE_RATE,
    }


@app.post("/generate/track", summary="Generate a single steered track for queue playback")
async def generate_track(req: TrackRequest):
    """
    Fast single-track generation (steered only, no 'before').
    Use this for continuous playback: request the next track while the current one plays.
    """
    try:
        prompt = _build_prompt(req.mood, req.instrument)
        return JSONResponse(
            _generate_steered_track(prompt, req.tinnitus_hz, req.duration_s, req.lam)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


CALMING_PROMPTS = [
    "very gentle and slow piano, soft reverb, minimal notes, deep breathing pace, calm and soothing",
    "warm ambient pad with slow strings, extremely calm and peaceful, spa music",
    "soft rainfall with gentle piano chords, very slow tempo, deeply relaxing",
]
_calming_idx = 0


@app.post("/generate/calming", summary="Generate stress-relief music (GSR spike response)")
async def generate_calming(req: TrackRequest):
    """
    Generates calming music for stress-spike response.
    Uses a curated calming prompt, ignoring the request prompt.
    The frontend should crossfade to this track when GSR spikes.
    """
    global _calming_idx
    prompt = CALMING_PROMPTS[_calming_idx % len(CALMING_PROMPTS)]
    _calming_idx += 1
    try:
        return JSONResponse(
            _generate_steered_track(prompt, req.tinnitus_hz, req.duration_s, req.lam)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
