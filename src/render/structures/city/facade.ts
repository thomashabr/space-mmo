import { Color, MeshStandardMaterial, Vector3 } from 'three'

export interface FacadeLook {
  /** Paint of the walls, picked house by house. */
  walls: readonly [string, string, string]
  /** Light of most windows, and of the few that are up to something else. */
  windows: readonly [string, string, string]
  /** The flame in the middle that everything is lit by. */
  flame: string
}

/** Meters. Neighboring windows belong to one flat, and flats make up a block. */
const GRID = { window: [7.5, 5.2], block: [46, 31] }

/**
 * Walls with a million windows. They are drawn by the graphics card, because no picture
 * of them could be sharp from close up and quiet from eight kilometers away.
 */
export function createFacade({ walls, windows, flame }: FacadeLook, hearth: Vector3): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: '#ffffff', metalness: 0.35, roughness: 0.62, envMapIntensity: 0.9 })
  const uniforms = {
    uWalls: { value: walls.map((tone) => new Color(tone)) },
    uWindows: { value: windows.map((tone) => new Color(tone)) },
    uFlame: { value: new Color(flame) },
    uHearth: { value: hearth },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aWall;
        varying vec3 vWall;
        varying vec3 vSpot;
        varying vec3 vOutward;
        varying float vHouse;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 stretch = vec3(1.0);
        vSpot = position;
        vOutward = normal;
        vHouse = 0.37;
        #ifdef USE_INSTANCING
          stretch = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vSpot = (instanceMatrix * vec4(position, 1.0)).xyz;
          vOutward = normalize(mat3(instanceMatrix) * (normal / (stretch * stretch)));
          vHouse = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        #endif
        vWall = vec3(aWall.x * (aWall.z > 0.5 && aWall.z < 1.5 ? stretch.z : stretch.x), aWall.y * (aWall.z > 1.5 ? stretch.z : stretch.y), aWall.z);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uWalls[3];
        uniform vec3 uWindows[3];
        uniform vec3 uFlame;
        uniform vec3 uHearth;
        varying vec3 vWall;
        varying vec3 vSpot;
        varying vec3 vOutward;
        varying float vHouse;
        float dice(vec2 cell, float seed) {
          vec3 p = fract(vec3(cell.xyx) * 0.1031 + seed * 7.13);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        /** How much of a pixel one step of the wall covers. */
        float blur(vec2 grid) { vec2 w = fwidth(grid); return max(w.x, w.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 panel = vWall.xy / vec2(34.0, 21.0);
        float plate = dice(floor(panel), vHouse);
        float seam = blur(panel);
        vec3 paint = vHouse < 0.5 ? uWalls[0] : vHouse < 0.82 ? uWalls[1] : uWalls[2];
        diffuseColor.rgb = paint * mix(1.0, 0.86 + plate * 0.28, 1.0 - smoothstep(0.4, 1.2, seam));
        vec2 toEdge = min(fract(panel), 1.0 - fract(panel));
        diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.05, min(toEdge.x, toEdge.y * 0.7))) * (1.0 - smoothstep(0.03, 0.2, seam));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          bool isRoof = vWall.z > 1.5;
          vec2 block = vWall.xy / vec2(${GRID.block.map((v) => v.toFixed(1)).join(', ')});
          vec2 pane = vWall.xy / vec2(${GRID.window.map((v) => v.toFixed(1)).join(', ')});
          float busy = dice(floor(block), vHouse + 0.21);
          float blockBlur = smoothstep(0.35, 1.3, blur(block));
          float paneBlur = smoothstep(0.3, 0.95, blur(pane));
          // Whole blocks sleep, others work through the night.
          float awake = mix(pow(busy, 5.0) * 1.7 + 0.02, 0.3, blockBlur);
          vec2 inPane = abs(fract(pane) - 0.5);
          float frame = smoothstep(0.36, 0.3, inPane.x) * smoothstep(0.3, 0.24, inPane.y);
          float isLit = step(1.0 - awake, dice(floor(pane), vHouse + 0.63));
          // From afar a few windows melt into one spark, and only from very far into a glow.
          vec2 group = pane * 0.5;
          float spark = step(1.0 - awake * 0.62, dice(floor(group), vHouse + 0.17)) * (0.4 + dice(floor(group), 0.31));
          float farther = smoothstep(0.55, 1.5, blur(group));
          float light = mix(frame * isLit * (0.45 + dice(floor(pane), 0.9) * 0.9), mix(spark * 0.36, awake * 0.1, farther), paneBlur);
          float mood = dice(floor(block * vec2(1.0, 0.5)), vHouse + 0.4);
          vec3 tint = mood < 0.72 ? uWindows[0] : mood < 0.93 ? uWindows[1] : uWindows[2];
          if (!isRoof) totalEmissiveRadiance += tint * light * 3.4;
          else totalEmissiveRadiance += uWindows[0] * step(0.965, dice(floor(vWall.xy / 17.0), vHouse)) * 0.9 * (1.0 - smoothstep(0.3, 1.0, blur(vWall.xy / 17.0)));
          // The flame lights whatever looks inwards.
          vec3 inwards = uHearth - vSpot;
          float away = length(inwards);
          float facing = max(dot(normalize(vOutward), inwards / away), 0.0) * 0.9 + 0.1;
          totalEmissiveRadiance += diffuseColor.rgb * uFlame * facing * 5200000.0 / (away * away + 400000.0);
        }`)
  }
  material.customProgramCacheKey = () => 'facade'
  return material
}
