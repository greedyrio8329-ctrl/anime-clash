import type { Material } from '../../../src/shared/palette.ts';

/**
 * Effect colour families. Every shape is drawn in tones 1-6 of family 1 unless it needs several colours;
 * the game swaps the family at spawn, so one drawing serves gold, pink or cyan sparks.
 */
export const F = {
  gold: 1, pink: 2, cyan: 3, white: 4, ink: 5, seal: 6, smoke: 7, dust: 8, fire: 9, paper: 10, jade: 11, soot: 12, violet: 13, shell: 14,
} as const;

export function fxMaterials(): (Material | null)[] {
  const m: (Material | null)[] = [];
  m[F.gold] = { ramp: ['#a03a18', '#ef7a1c', '#ffb52e', '#ffe27a', '#fffbe6'], line: '#5a1c12', glow: 0.75 };
  m[F.pink] = { ramp: ['#8a1650', '#e0327c', '#ff6aa6', '#ffb0d0', '#fff2f8'], line: '#4a0c30', glow: 0.75 };
  m[F.cyan] = { ramp: ['#0c5a86', '#149ccc', '#3fd8f0', '#a4f6fa', '#f2ffff'], line: '#08304e', glow: 0.75 };
  m[F.white] = { ramp: ['#7a86b8', '#b4c0e6', '#e2eaff', '#ffffff', '#ffffff'], line: '#3c4470', glow: 0.8 };
  m[F.ink] = { ramp: ['#070914', '#0c1020', '#151b32', '#28345a', '#5a78ac'], line: '#8ef4ee', glow: 0 };
  m[F.seal] = { ramp: ['#8a1410', '#d42a1c', '#ff5236', '#ff9470', '#ffe4d4'], line: '#4a0a0c', glow: 0.7 };
  m[F.smoke] = { ramp: ['#2c2f4a', '#474c6c', '#6e7596', '#a0a8c4', '#d6dcec'], line: '#1c1e34' };
  m[F.dust] = { ramp: ['#4c4250', '#75677a', '#a39196', '#cfbeb6', '#f0e6da'], line: '#332c3a' };
  m[F.fire] = { ramp: ['#7a1420', '#d83a1c', '#ff8a22', '#ffd24a', '#fffce0'], line: '#3c0c18', glow: 0.8 };
  m[F.paper] = { ramp: ['#9fb8c8', '#c8dbe4', '#e8f2f4', '#fbfeff', '#ffffff'], line: '#54e0dc', glow: 0.25 };
  m[F.jade] = { ramp: ['#0a5048', '#12907c', '#34d0ac', '#9cf6d8', '#effff8'], line: '#062e30', glow: 0.7 };
  m[F.soot] = { ramp: ['#171522', '#262236', '#3a3450', '#564e6e', '#7c7494'], line: '#0c0a14' };
  m[F.violet] = { ramp: ['#3c1a78', '#6a34c0', '#9d64f0', '#d0acff', '#f8f0ff'], line: '#200c48', glow: 0.75 };
  m[F.shell] = { ramp: ['#6a2a1c', '#a84a26', '#e07c34', '#ffb85c', '#ffeaae'], line: '#30121a' };
  return m;
}
