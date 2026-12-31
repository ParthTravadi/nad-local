import test from 'node:test';
import assert from 'node:assert/strict';
import { downsampleTo16kHz, fileExtensionForMime } from './audio-resampler';

test('downsampleTo16kHz preserves empty input and equal sample rate', () => {
  assert.equal(downsampleTo16kHz(new Float32Array(0), 48000).length, 0);
  const same = new Float32Array([0.1, 0.2, -0.3]);
  assert.deepEqual(downsampleTo16kHz(same, 16000, 16000), same);
});

test('downsampleTo16kHz reduces 48 kHz mono PCM to 16 kHz cleanly', () => {
  const input = new Float32Array(4800);
  for (let i = 0; i < input.length; i++) input[i] = 0.5;
  const out = downsampleTo16kHz(input, 48000, 16000);
  assert.equal(out.length, 1600);
  assert.ok(Math.abs(out[100] - 0.5) < 1e-5);
});

test('fileExtensionForMime maps Safari and Chromium containers properly', () => {
  assert.equal(fileExtensionForMime('audio/mp4;codecs=mp4a.40.2'), 'm4a');
  assert.equal(fileExtensionForMime('audio/webm;codecs=opus'), 'webm');
  assert.equal(fileExtensionForMime('audio/ogg;codecs=opus'), 'ogg');
});
