import { describe, it, expect } from 'vitest';
import * as tf from '@tensorflow/tfjs';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createModel } from '../src/model.js';
import { saveModel, loadModel } from '../src/io.js';

describe('io', () => {
  it('saves and loads model correctly with custom loader', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hyper4-'));
    const model = createModel();
    await saveModel(model, tmpDir);
    const loaded = await loadModel(tmpDir);
    expect(loaded.weights.length).toBe(model.weights.length);
  });

  it('saved model can be loaded with tf.loadLayersModel (browser path)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hyper4-'));
    const model = createModel();
    await saveModel(model, tmpDir);

    // Simulate browser loading: read files and use tf.io.fromMemory
    const modelJson = JSON.parse(fs.readFileSync(path.join(tmpDir, 'model.json'), 'utf-8'));
    const weightsBuf = fs.readFileSync(path.join(tmpDir, 'weights.bin'));

    const loaded = await tf.loadLayersModel(tf.io.fromMemory({
      modelTopology: modelJson.modelTopology,
      weightSpecs: modelJson.weightsManifest[0].weights,
      weightData: new Uint8Array(weightsBuf).buffer,
    }));

    // If weight names don't match layer variables, this throws during load
    expect(loaded.weights.length).toBe(model.weights.length);
  });

  it('saved model produces identical predictions after reload', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hyper4-'));
    const model = createModel();
    await saveModel(model, tmpDir);

    const input = tf.randomNormal([1, 5, 5, 5]);
    const original = (model.predict(input) as tf.Tensor).dataSync();

    const loaded = await loadModel(tmpDir);
    const reloaded = (loaded.predict(input) as tf.Tensor).dataSync();

    expect(reloaded.length).toBe(original.length);
    for (let i = 0; i < original.length; i++) {
      expect(reloaded[i]).toBeCloseTo(original[i], 5);
    }
  });
});
