import type { Agent } from './agent.js';
import { CnnAgent } from './cnn-agent.js';
import type { TfLayersModel, TfModule } from './cnn-agent.js';

/**
 * Dynamically load TensorFlow.js and the bundled CNN model.
 * Returns null if loading fails (e.g. model file missing), letting the
 * caller fall back to a different agent.
 */
export async function loadCnnAgent(modelUrl: string): Promise<Agent | null> {
  try {
    const tf = await import('@tensorflow/tfjs');
    const model = (await tf.loadLayersModel(modelUrl)) as unknown as TfLayersModel;
    return new CnnAgent(model, tf as unknown as TfModule);
  } catch (err) {
    console.warn('Failed to load CNN agent, falling back to random:', err);
    return null;
  }
}
