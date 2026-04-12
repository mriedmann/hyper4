import * as tf from '@tensorflow/tfjs';
import fs from 'fs';
import path from 'path';

/**
 * Save a model's weights to a directory as JSON + binary.
 * Works in pure Node.js without @tensorflow/tfjs-node.
 *
 * Uses tf.io.encodeWeights() which correctly names weights using each
 * LayerVariable's originalName (e.g. "conv2d_Conv2D1/kernel"). This is
 * required so the model can be loaded by tf.loadLayersModel() in the browser.
 */
export async function saveModel(model: tf.LayersModel, dir: string): Promise<void> {
  fs.mkdirSync(dir, { recursive: true });

  // Collect named tensors from the model's LayerVariables
  const namedTensors: tf.NamedTensorMap = {};
  for (const v of model.weights) {
    namedTensors[v.originalName] = v.read();
  }

  // Encode into standard TF.js format (manifest + binary)
  const { data, specs } = await tf.io.encodeWeights(namedTensors);

  const topology = model.toJSON(undefined, false);
  fs.writeFileSync(
    path.join(dir, 'model.json'),
    JSON.stringify({
      modelTopology: topology,
      weightsManifest: [
        {
          paths: ['weights.bin'],
          weights: specs,
        },
      ],
    })
  );

  fs.writeFileSync(path.join(dir, 'weights.bin'), Buffer.from(data));
}

/**
 * Load a model from a directory saved by saveModel.
 */
export async function loadModel(dir: string): Promise<tf.LayersModel> {
  const modelJson = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf-8'));
  const weightsBuf = fs.readFileSync(path.join(dir, 'weights.bin'));

  const model = await tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: modelJson.modelTopology,
      weightSpecs: modelJson.weightsManifest[0].weights,
      weightData: new Uint8Array(weightsBuf).buffer,
    })
  );

  return model;
}
