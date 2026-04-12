import * as tf from '@tensorflow/tfjs';
import { ACTION_SPACE_SIZE } from './encoding.js';
import { BOARD_SIZE } from 'hyper4-core/types.js';

const INPUT_PLANES = 5;

/**
 * Create the CNN model for Hyper4.
 *
 * Input: [5, 5, 5] (5x5 board, 5 feature planes)
 * Output: [625] probability distribution over actions
 */
export function createModel(): tf.LayersModel {
  const model = tf.sequential();

  model.add(tf.layers.conv2d({
    inputShape: [BOARD_SIZE, BOARD_SIZE, INPUT_PLANES],
    filters: 16,
    kernelSize: 3,
    padding: 'same',
    activation: 'relu',
  }));

  model.add(tf.layers.conv2d({
    filters: 32,
    kernelSize: 3,
    padding: 'same',
    activation: 'relu',
  }));

  model.add(tf.layers.flatten());

  model.add(tf.layers.dense({
    units: 64,
    activation: 'relu',
  }));

  model.add(tf.layers.dense({
    units: ACTION_SPACE_SIZE,
    activation: 'softmax',
  }));

  return model;
}

/**
 * Clone a model's weights into a new model instance.
 *
 * Note: tensors returned by getWeights() are the model's live internal
 * tensors - we must NOT dispose them. setWeights() copies data via
 * assign(), so the cloned tensors we passed in can be disposed.
 */
export function cloneModelWeights(source: tf.LayersModel): tf.LayersModel {
  const target = createModel();
  const clones = source.getWeights().map((w) => w.clone());
  target.setWeights(clones);
  clones.forEach((c) => c.dispose());
  return target;
}

/**
 * Mutate a model's weights in-place by adding Gaussian noise.
 *
 * Note: tensors from getWeights() are the model's internal tensors.
 * setWeights() uses assign() which copies values; after that the
 * `mutated` tensors are no longer referenced and can be disposed.
 * The original tensors from getWeights() MUST NOT be disposed - they
 * are still held by the model's LayerVariable instances.
 */
export function mutateWeights(model: tf.LayersModel, sigma: number): void {
  const weights = model.getWeights();
  const mutated = weights.map((w) => {
    const noise = tf.randomNormal(w.shape, 0, sigma);
    const result = w.add(noise);
    noise.dispose();
    return result;
  });
  model.setWeights(mutated);
  mutated.forEach((m) => m.dispose());
}
