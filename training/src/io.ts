import * as tf from '@tensorflow/tfjs';
import fs from 'fs';
import path from 'path';

/**
 * Save a model's weights to a directory as JSON files.
 * Works without @tensorflow/tfjs-node.
 */
export async function saveModel(model: tf.LayersModel, dir: string): Promise<void> {
  fs.mkdirSync(dir, { recursive: true });

  // Save topology
  const topology = model.toJSON(undefined, false);
  fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify({
    modelTopology: topology,
    weightsManifest: [{
      paths: ['weights.bin'],
      weights: model.getWeights().map((w, i) => ({
        name: `weight_${i}`,
        shape: w.shape,
        dtype: w.dtype,
      })),
    }],
  }));

  // Save weights as binary
  const weightData = model.getWeights().map((w) => w.dataSync());
  let totalBytes = 0;
  for (const d of weightData) totalBytes += d.byteLength;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new Uint8Array(buffer);
  let offset = 0;
  for (const d of weightData) {
    const bytes = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    view.set(bytes, offset);
    offset += bytes.length;
  }

  fs.writeFileSync(path.join(dir, 'weights.bin'), Buffer.from(buffer));
}

/**
 * Load a model from a directory saved by saveModel.
 */
export async function loadModel(dir: string): Promise<tf.LayersModel> {
  const modelJson = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf-8'));
  const weightsBuf = fs.readFileSync(path.join(dir, 'weights.bin'));

  const manifest = modelJson.weightsManifest[0].weights as Array<{
    name: string;
    shape: number[];
    dtype: string;
  }>;

  const weightSpecs: tf.io.WeightsManifestEntry[] = manifest.map((w) => ({
    name: w.name,
    shape: w.shape,
    dtype: w.dtype as 'float32',
  }));

  const model = await tf.loadLayersModel(tf.io.fromMemory(
    modelJson.modelTopology,
    weightSpecs,
    new Uint8Array(weightsBuf).buffer,
  ));

  return model;
}
