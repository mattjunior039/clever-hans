// Writes the model the page ships: Recompute's MobileNetV3 with two extra outputs, weights unchanged.
import fs from 'node:fs';
import { LAST, MIDDLE } from '../src/layers.ts';
import { fetchModel } from './fetch-model.ts';
import { addOutputs } from './onnx-outputs.ts';

fs.mkdirSync('public/model', { recursive: true });
fs.writeFileSync('public/model/two-depths.onnx', addOutputs(await fetchModel(), [MIDDLE, LAST]));
console.log('wrote public/model/two-depths.onnx');
