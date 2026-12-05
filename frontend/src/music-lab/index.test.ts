import { assert, test } from "vitest";
import { chromaColor, dominantPitchClass, downsamplePeaks, freqToMidi, midiToFreq, midiToName, normalize, secondsToClock } from "./index";

test("midi/frequency conversions", () => {
  assert.equal(midiToFreq(69), 440);
  assert.ok(Math.abs(freqToMidi(261.6256) - 60) < 1e-3);
  assert.equal(midiToName(60), "C4");
  assert.equal(midiToName(61), "C#4");
});

test("normalize and peaks", () => {
  assert.deepEqual(normalize([0, 2, -4]), [0, 0.5, -1]);
  assert.deepEqual(normalize([0, 0]), [0, 0]);
  const p = downsamplePeaks([0, 1, -1, 0.5, 0.25, -0.5], 3);
  assert.deepEqual(p, { min: [0, -1, -0.5], max: [1, 0.5, 0.25] });
});

test("chroma helpers", () => {
  const chroma = new Array(12).fill(0.1);
  chroma[9] = 0.9;
  assert.deepEqual(dominantPitchClass(chroma), { index: 9, name: "A" });
  assert.match(chromaColor(0), /^hsl\(0 80% /);
});

test("clock formatting", () => {
  assert.equal(secondsToClock(75.4), "1:15");
  assert.equal(secondsToClock(NaN), "0:00");
});
