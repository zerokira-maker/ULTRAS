/**
 * Poses of the footballers of the shot view: eleven joints in metres (right, forward, up) around where he stands,
 * for somebody who looks forward. Pure numbers: shotCanvas.ts mixes and draws them.
 */
export const JOINTS = 11;
export const HIP = 0;
export const NECK = 1;
export const HEAD = 2;
export const KNEE_L = 3;
export const FOOT_L = 4;
export const KNEE_R = 5;
export const FOOT_R = 6;
export const ELBOW_L = 7;
export const HAND_L = 8;
export const ELBOW_R = 9;
export const HAND_R = 10;

export type Pose = Float32Array;
type P = readonly [number, number, number];
/** In the order of the joints. */
const pose = (...joints: readonly P[]): Pose => new Float32Array(joints.flat());
/** The same pose the other way round. */
const mirror = (p: Pose): Pose => {
  const out = new Float32Array(p.length);
  const from = [HIP, NECK, HEAD, KNEE_R, FOOT_R, KNEE_L, FOOT_L, ELBOW_R, HAND_R, ELBOW_L, HAND_L];
  from.forEach((j, i) => {
    out[i * 3] = -(p[j * 3] as number);
    out[i * 3 + 1] = p[j * 3 + 1] as number;
    out[i * 3 + 2] = p[j * 3 + 2] as number;
  });
  return out;
};

export const STAND = pose([0, 0, 0.95], [0, 0.02, 1.48], [0, 0.05, 1.68], [-0.13, 0.05, 0.5], [-0.16, 0, 0.06], [0.13, 0.05, 0.5], [0.16, 0, 0.06], [-0.31, -0.04, 1.19], [-0.34, 0.08, 0.93], [0.31, -0.04, 1.19], [0.34, 0.08, 0.93]);
export const RUN_R = pose([0, 0, 0.93], [0.02, 0.16, 1.44], [0.02, 0.24, 1.63], [-0.12, -0.08, 0.5], [-0.13, -0.52, 0.5], [0.12, 0.38, 0.7], [0.12, 0.46, 0.24], [-0.34, 0.3, 1.18], [-0.22, 0.52, 1.36], [0.36, -0.18, 1.2], [0.36, -0.06, 0.94]);
export const RUN_L = mirror(RUN_R);
/** The kicking leg behind, arms open for balance. */
export const BACKSWING = pose([0, 0, 0.9], [-0.12, 0.04, 1.42], [-0.13, 0.12, 1.61], [-0.16, 0.16, 0.48], [-0.24, 0.12, 0.06], [0.2, -0.24, 0.56], [0.3, -0.66, 0.72], [-0.45, 0.12, 1.38], [-0.76, 0.24, 1.46], [0.33, -0.22, 1.24], [0.52, -0.4, 1.1]);
export const STRIKE = pose([0, 0.04, 0.89], [-0.16, 0, 1.4], [-0.17, 0.1, 1.59], [-0.16, 0.1, 0.48], [-0.24, 0, 0.06], [0.12, 0.3, 0.56], [0.1, 0.46, 0.12], [-0.46, -0.08, 1.34], [-0.76, -0.12, 1.3], [0.24, 0.1, 1.2], [0.44, 0.24, 1.08]);
export const FOLLOW = pose([0, 0.12, 0.96], [-0.1, -0.02, 1.48], [-0.1, 0.07, 1.68], [-0.14, 0.08, 0.52], [-0.2, -0.06, 0.12], [0.06, 0.52, 0.98], [-0.04, 0.92, 1.12], [-0.46, -0.14, 1.36], [-0.72, -0.3, 1.22], [0.26, 0.22, 1.3], [0.3, 0.46, 1.42]);
export const JOY = pose([0, 0, 0.94], [0, -0.02, 1.48], [0, 0, 1.69], [-0.2, 0.06, 0.5], [-0.32, 0, 0.06], [0.2, 0.06, 0.5], [0.32, 0, 0.06], [-0.4, 0, 1.7], [-0.52, 0.02, 2.06], [0.4, 0, 1.7], [0.52, 0.02, 2.06]);
export const DESPAIR = pose([0, 0, 0.93], [0, 0.08, 1.45], [0, 0.18, 1.6], [-0.14, 0.05, 0.5], [-0.2, 0, 0.06], [0.14, 0.05, 0.5], [0.2, 0, 0.06], [-0.42, 0.08, 1.62], [-0.12, 0.12, 1.76], [0.42, 0.08, 1.62], [0.12, 0.12, 1.76]);
/** The goalkeeper: ready, ball in his hands, stretched to one side, coming out. */
export const READY = pose([0, -0.06, 0.8], [0, 0.12, 1.3], [0, 0.22, 1.48], [-0.28, 0.14, 0.46], [-0.34, 0, 0.06], [0.28, 0.14, 0.46], [0.34, 0, 0.06], [-0.42, 0.14, 1.06], [-0.56, 0.36, 1.06], [0.42, 0.14, 1.06], [0.56, 0.36, 1.06]);
export const CATCH = pose([0, -0.06, 0.84], [0, 0.1, 1.34], [0, 0.2, 1.52], [-0.18, 0.14, 0.48], [-0.24, 0, 0.06], [0.18, 0.14, 0.48], [0.24, 0, 0.06], [-0.3, 0.2, 1.04], [-0.1, 0.42, 1.08], [0.3, 0.2, 1.04], [0.1, 0.42, 1.08]);
export const DIVE_R = pose([0, 0, 0.55], [0.5, 0.02, 0.72], [0.72, 0.06, 0.78], [-0.42, 0.06, 0.38], [-0.86, -0.1, 0.42], [-0.3, 0.02, 0.72], [-0.74, 0, 0.86], [0.82, 0.08, 0.72], [1.2, 0.1, 0.86], [0.78, 0, 1], [1.2, 0.08, 1.02]);
export const DIVE_L = mirror(DIVE_R);
export const SPREAD = pose([0, 0, 0.72], [0, 0.12, 1.22], [0, 0.22, 1.4], [-0.36, 0.2, 0.42], [-0.5, 0, 0.06], [0.36, 0.2, 0.42], [0.5, 0, 0.06], [-0.5, 0.12, 1.02], [-0.82, 0.24, 0.8], [0.5, 0.12, 1.02], [0.82, 0.24, 0.8]);
/** A defender throws a leg at it. */
export const BLOCK = pose([0, 0, 0.72], [-0.16, 0, 1.2], [-0.2, 0.06, 1.39], [-0.3, 0.12, 0.4], [-0.44, -0.12, 0.06], [0.42, 0.14, 0.52], [0.84, 0.2, 0.36], [-0.5, -0.1, 1.12], [-0.72, -0.14, 0.94], [0.18, -0.2, 1.1], [0.32, -0.36, 0.96]);
/** Where the hands of a goalkeeper stretched to the right are: right and up. */
export const REACH = { right: 1.2, up: 0.94, chest: 1.08, forward: 0.42 } as const;

/** Moves `into` towards a pose by a share. */
export function blend(into: Pose, to: Pose, share: number): void {
  if (share <= 0) return;
  const k = Math.min(1, share);
  for (let i = 0; i < into.length; i++) into[i] = (into[i] as number) + ((to[i] as number) - (into[i] as number)) * k;
}
