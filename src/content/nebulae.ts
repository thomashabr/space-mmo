// The clouds around every system. Each one has its own gas, its own light and its own mood,
// so that pilots know where they are before they have read a single word.

import type { SystemId } from '../sim/types.ts'

type Way = readonly [x: number, y: number, z: number]

/** Young stars that light the gas around them. */
export interface Glow {
  /** Direction in which they are seen. */
  at: Way
  power: number
  color: string
  /** How far behind the first clouds they sit. Closer ones shine through the gas, distant ones only outline it. */
  far?: number
}

export interface NebulaLook {
  /** Colors of the gas, from the most to the least common. */
  gas: readonly [string, string, string]
  /** Dust so thick that no light comes through. */
  dust: string
  /** Light that comes from everywhere. */
  ambient: string
  /** What is left where there is no gas at all. */
  deep: string
  /** Four at most. */
  glows: readonly Glow[]
  /** Above 1 for many small clouds, below for a few big ones. */
  scale: number
  /** Share of the sky that stays empty, 0 to 1. */
  empty: number
  /** Width of the edges of clouds. */
  soft: number
  thickness: number
  /** Threads instead of billows, 0 to 1. */
  wisps: number
  /** Gathers clouds in a belt around the sky. */
  belt: { axis: Way; narrow: number; gain: number }
  seed: Way
  /** The clouds are turned so that the star of the system stands here when it is seen from its first place. */
  star: Way
}

export const NEBULAE: Record<SystemId, NebulaLook> = {
  /** Burnt gold and cream, dust everywhere. */
  jewelbox: {
    gas: ['#bd8c58', '#e8c896', '#96644a'],
    dust: '#28180e',
    ambient: '#553d27',
    deep: '#070504',
    glows: [
      { at: [-0.5, 0.18, -0.85], power: 1.1, color: '#ffe9c8' },
      // Where pilots look when they come home.
      { at: [0.95, 0.02, -0.42], power: 1.15, color: '#ffd2a0' },
      { at: [0.75, -0.3, 0.6], power: 0.7, color: '#ffb878' },
      { at: [-0.2, 0.3, 0.9], power: 0.5, color: '#e8bc8c' },
    ],
    scale: 1.9,
    empty: 0.44,
    soft: 0.2,
    thickness: 7,
    wisps: 0.35,
    belt: { axis: [0.25, 1, 0.1], narrow: 1.4, gain: 0.06 },
    seed: [3.1, 8.4, 1.7],
    star: [-0.5, 0.18, -0.85],
  },
  /** A cold green sea with embers in it. */
  campfire: {
    gas: ['#5c9a9e', '#9cd0d4', '#8f9a86'],
    dust: '#0b181c',
    ambient: '#1a343a',
    deep: '#020607',
    glows: [
      { at: [0.65, 0.1, -0.8], power: 0.95, color: '#d4fbff' },
      { at: [-0.75, 0, -0.6], power: 0.6, color: '#8fdcd8' },
      { at: [0, -0.1, 0.9], power: 0.7, color: '#98dce4' },
    ],
    scale: 1.8,
    empty: 0.45,
    soft: 0.19,
    thickness: 6.5,
    wisps: 0.42,
    belt: { axis: [0.1, 1, 0.5], narrow: 1, gain: 0.05 },
    seed: [5.5, 3.3, 14.1],
    star: [0.65, 0.1, -0.8],
  },
  /** Old blood and rust, where stars are still being made. */
  nursery: {
    gas: ['#ac6c58', '#d89c80', '#80525a'],
    dust: '#200d0b',
    ambient: '#432420',
    deep: '#080404',
    glows: [
      { at: [0.5, 0.25, -0.8], power: 1, color: '#ffceae' },
      { at: [-0.75, -0.25, -0.5], power: 0.8, color: '#ff9a7c' },
      { at: [0, 0.2, 0.9], power: 0.6, color: '#e8967c' },
    ],
    scale: 1.8,
    empty: 0.41,
    soft: 0.19,
    thickness: 7,
    wisps: 0.35,
    belt: { axis: [0.3, 1, 0.3], narrow: 1, gain: 0.06 },
    seed: [2.2, 17.5, 8.8],
    star: [0.5, 0.25, -0.8],
  },
  /** Blue-grey thunderclouds around a giant. */
  lighthouse: {
    gas: ['#8295ae', '#b8cbe0', '#8c8ea6'],
    dust: '#10151e',
    ambient: '#28323f',
    deep: '#040507',
    glows: [
      { at: [0.25, 0.3, -0.85], power: 1.2, color: '#eaf4ff' },
      { at: [-0.9, -0.1, -0.3], power: 0.55, color: '#aebfff' },
      { at: [0.3, 0.1, 0.9], power: 0.6, color: '#b4cdec' },
    ],
    scale: 1.9,
    empty: 0.41,
    soft: 0.18,
    thickness: 8,
    wisps: 0.25,
    belt: { axis: [0.4, 1, -0.2], narrow: 1, gain: 0.05 },
    seed: [9.9, 4.2, 2.1],
    star: [0.25, 0.3, -0.85],
  },
  /** Clear and black, with one river of light. */
  duet: {
    gas: ['#a08a78', '#d8c4a8', '#8494b4'],
    dust: '#120d0a',
    ambient: '#1c1612',
    deep: '#030304',
    glows: [
      { at: [0.62, 0.12, -0.78], power: 0.9, color: '#ffd8a4' },
      { at: [-0.7, 0.3, -0.6], power: 0.45, color: '#a8c0ff' },
    ],
    scale: 2.1,
    empty: 0.56,
    soft: 0.2,
    thickness: 5,
    wisps: 0.5,
    belt: { axis: [-0.5, 1, 0.12], narrow: 7, gain: 0.15 },
    seed: [15.7, 2.1, 9.3],
    star: [0.5, 0.1, -0.86],
  },
  /** The edge of the map: black, silent, full of stars. */
  metronome: {
    gas: ['#7e7a94', '#aca6be', '#907e7c'],
    dust: '#0a090d',
    ambient: '#111118',
    deep: '#020203',
    glows: [
      { at: [0.6, 0.05, -0.8], power: 0.55, color: '#e4e8ff' },
      { at: [-0.7, -0.1, -0.6], power: 0.3, color: '#ffd0b0' },
    ],
    scale: 2.2,
    empty: 0.5,
    soft: 0.18,
    thickness: 6,
    wisps: 0.5,
    belt: { axis: [0.28, 1, 0.12], narrow: 9, gain: 0.13 },
    seed: [7.7, 6.1, 19.3],
    star: [0.6, 0.35, -0.7],
  },
  /** A violet storm with fire along its edge. */
  maw: {
    gas: ['#9484b8', '#c8b4d8', '#d09070'],
    dust: '#1b1424',
    ambient: '#352c48',
    deep: '#060509',
    glows: [
      { at: [-0.75, 0.35, -0.6], power: 1.1, color: '#ece0ff' },
      { at: [0.8, -0.15, -0.55], power: 1, color: '#ffb87c' },
      { at: [0.1, 0.3, 0.9], power: 0.6, color: '#b0b8ff' },
    ],
    scale: 1.9,
    empty: 0.42,
    soft: 0.19,
    thickness: 7,
    wisps: 0.4,
    belt: { axis: [0.6, 1, 0.2], narrow: 0.6, gain: 0.05 },
    seed: [12.2, 1.4, 6.6],
    star: [-0.75, 0.35, -0.6],
  },
  /** Absinthe: threads of green and gold in the dark. */
  birdcage: {
    gas: ['#7c9a54', '#d2d08c', '#4c7a60'],
    dust: '#0b130b',
    ambient: '#142216',
    deep: '#020403',
    glows: [
      { at: [-0.6, 0.15, -0.8], power: 0.85, color: '#f6f0b0' },
      { at: [0.8, -0.1, -0.5], power: 0.5, color: '#9cd89c' },
      { at: [0.1, 0.25, 0.95], power: 0.5, color: '#cce28c' },
    ],
    scale: 1.7,
    empty: 0.52,
    soft: 0.17,
    thickness: 7,
    wisps: 0.65,
    belt: { axis: [-0.3, 1, 0.25], narrow: 2.2, gain: 0.08 },
    seed: [21.3, 5.9, 3.4],
    star: [-0.6, 0.15, -0.8],
  },
  /** A warm blue sea into which light falls from above. */
  aquarium: {
    gas: ['#3e68c4', '#8cb8f6', '#2a4ca4'],
    dust: '#050c1e',
    ambient: '#142c62',
    deep: '#02050e',
    glows: [
      { at: [0.35, 0.8, -0.5], power: 1.25, color: '#d2e8ff' },
      { at: [-0.85, 0.35, -0.4], power: 0.7, color: '#6cacff' },
      { at: [0.5, -0.25, 0.85], power: 0.6, color: '#ffa0c8' },
    ],
    scale: 1.5,
    empty: 0.37,
    soft: 0.24,
    thickness: 6,
    wisps: 0.25,
    belt: { axis: [0.2, 1, 0.1], narrow: 0.7, gain: 0.05 },
    seed: [4.4, 11.8, 23.6],
    star: [0.35, 0.3, -0.8],
  },
  /** Ink that somebody spilled in milk, on black. */
  chinashop: {
    gas: ['#9aa8c4', '#dfe4ec', '#4668b8'],
    dust: '#06080e',
    ambient: '#101624',
    deep: '#020203',
    glows: [
      { at: [0.55, 0.2, -0.8], power: 0.9, color: '#fff8f0' },
      { at: [-0.8, 0.1, -0.5], power: 0.55, color: '#7c9cf0' },
      { at: [-0.1, -0.2, 0.95], power: 0.5, color: '#d4e0ff' },
    ],
    scale: 1.9,
    empty: 0.57,
    soft: 0.2,
    thickness: 5,
    wisps: 0.8,
    belt: { axis: [0.35, 1, -0.3], narrow: 5, gain: 0.12 },
    seed: [17.9, 8.3, 12.7],
    star: [0.55, 0.2, -0.8],
  },
}
