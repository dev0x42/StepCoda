"""Regenerate the original Signal Relay fixture using Python and an ffmpeg with libmp3lame."""
import argparse
from array import array
import math
from pathlib import Path
import random
import subprocess
import sys

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--ffmpeg", default="ffmpeg")
args = parser.parse_args()
rate = 44100
mix = array("f", [0]) * (rate * 16)
noise = random.Random(104)
tau = 2 * math.pi


def accent(start, length, voice, frequency=0):
    offset = round(start * rate)
    for i in range(round(length * rate)):
        t = i / rate
        if voice == "kick":
            sample = .52 * math.exp(-t * 20) * math.sin(tau * (48*t + 2*(1-math.exp(-t*36))))
        elif voice == "hat":
            sample = .13 * noise.uniform(-1, 1) * math.exp(-95*t)
        else:
            envelope = min(1, t / .003) * math.exp(-4*t/length) * min(1, (length-t)/.012)
            phase = tau * frequency * t
            sample = envelope * (.23*math.sin(phase) + .07*math.sin(2*phase) + .035*math.sin(3*phase))
        mix[offset+i] += sample


def at(beat):
    return .5 + min(beat, 16)*.5 + max(beat-16, 0)*.4


# Pickup, four phrases of a bass ostinato, and a repeated syncopated lead.
accent(.25, .12, "lead", 392)
melody = [(0, 72), (1.5, 75), (2, 79), (3, 77), (4, 72), (5.5, 70), (6, 67), (7.5, 70)]
for phrase in range(4):
    for beat, midi in melody:
        accent(at(phrase*8+beat), .17, "lead", 440 * 2**((midi-69)/12))
for beat in range(33):
    accent(at(beat), .16, "kick")
    if beat < 32:
        accent(at(beat+.5), .055, "hat")
        accent(at(beat), .21, "bass", [65.406, 77.782, 58.270, 51.913][(beat//4)%4])
accent(at(32), .62, "lead", 523.251)

pcm = array("h", (round(max(-1, min(1, sample))*32760) for sample in mix))
if sys.byteorder != "little":
    pcm.byteswap()
out = Path(__file__).resolve().parents[1] / "app/public/audio/signal-relay.mp3"
subprocess.run([args.ffmpeg, "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(rate),
                "-ac", "1", "-i", "pipe:0", "-codec:a", "libmp3lame", "-b:a", "160k",
                "-metadata", "title=Signal Relay", "-metadata", "artist=DDR Song Creator", str(out)],
               input=pcm.tobytes(), check=True)
