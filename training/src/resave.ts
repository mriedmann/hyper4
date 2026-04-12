/**
 * One-off migration: load a model that was saved with the legacy
 * generic weight names (weight_0, weight_1, ...) and re-save it with
 * the correct originalNames that tf.loadLayersModel expects.
 *
 * Usage: npx tsx src/resave.ts
 */
import * as tf from '@tensorflow/tfjs';
import fs from 'fs';
import path from 'path';
import { createModel } from './model.js';
import { saveModel } from './io.js';

const dir = path.resolve(import.meta.dirname, '../models/best');

console.log(`Migrating model at ${dir}...`);

const modelJson = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf-8'));
const weightsBuf = fs.readFileSync(path.join(dir, 'weights.bin'));

// Build a fresh model with the correct topology
const model = createModel();

// Decode the raw bytes into tensors using the legacy specs (shapes/dtypes
// are still correct; only the names are wrong). Then assign them by
// position into the model's weights.
const legacySpecs = modelJson.weightsManifest[0].weights as tf.io.WeightsManifestEntry[];
const decoded = tf.io.decodeWeights(new Uint8Array(weightsBuf).buffer, legacySpecs);

// decoded is a NamedTensorMap keyed by the legacy names — positional order matches model.weights
const tensors = legacySpecs.map((s) => decoded[s.name]);
model.setWeights(tensors);
tensors.forEach((t) => t.dispose());

await saveModel(model, dir);
console.log('Re-saved with correct weight names.');
model.dispose();
