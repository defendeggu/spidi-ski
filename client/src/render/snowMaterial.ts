import type { MeshStandardMaterialParameters } from 'three';
import { snowMaterial as kitSnow } from '../kit/snowMaterial';
import { graphics } from '../renderer';

/** The snow of the Spidi Kit at the graphics level of this game. */
export const snowMaterial = (kind: 'piste' | 'fresh', params: MeshStandardMaterialParameters) => kitSnow(kind, params, { low: graphics === 'low' });
