import * as THREE from 'three';

/* --- workshop bench --------------------------------------------------------
 * Only the workshop page builds this. The visualizer keeps the clean turntable;
 * the workshop puts the rig on a real bench with a pegboard behind it and a
 * parts tray in front, which is what makes assembly feel like a workbench.
 *
 * Every dimension here is a plain number, and the mat is sized from the case
 * footprint rather than typed in, so it can be checked without a renderer.
 * ------------------------------------------------------------------------- */

// Depth and width of the bench top, and how far forward it sits.
export const BENCH = {
  width: 2.45,
  depth: 1.62,
  z: 0.12,
  thickness: 0.06,
  lip: 0.012,
  lipExtra: 0.05,
};

// The pegboard stands behind the case, kept below the rig's top so it frames
// the case instead of towering over it as a bright wall.
export const PEGBOARD = {
  width: 2.1,
  height: 1.06,
  thickness: 0.04,
  z: -0.78,
  yOffset: 0.5,
  railHeight: 0.032,
  tools: 5,
  toolPitch: 0.4,
  toolFirstX: -0.8,
};

// Parts tray in front, divided into three bins.
export const TRAY = {
  width: 0.56,
  depth: 0.18,
  binEdges: [-1, 0, 1],
  x: -0.62,
  z: 0.52,
  pitch: 0.17,
};

// Anti-static mat under the rig. It must be big enough for the case feet to
// stand on it: a foot that overhangs the edge is half on bare wood, which is
// exactly the look the mat exists to avoid. Kept a little longer than wide so
// a deep case still sits inside it.
export const MAT = {
  width: 0.92,
  depth: 0.86,
  thickness: 0.005,
};

// How much room the mat leaves around a foot, given where the feet stand.
export function matCoversFeet(caseW, caseD, footInset, footRadius) {
  const footX = Math.max(0, caseW / 2 - footInset);
  const footZ = Math.max(0, caseD / 2 - footInset);
  return {
    fits: footX + footRadius <= MAT.width / 2 && footZ + footRadius <= MAT.depth / 2,
    overhangX: Number((footX + footRadius - MAT.width / 2).toFixed(4)),
    overhangZ: Number((footZ + footRadius - MAT.depth / 2).toFixed(4)),
  };
}

export function createWorkbench({ addBox, addCylinder, mat, platformY }) {
  const group = new THREE.Group();

  const benchTop = mat('ws-bench-top', () => new THREE.MeshStandardMaterial({ color: 0x3b2517, roughness: 0.82, metalness: 0.03 }));
  const benchEdge = mat('ws-bench-edge', () => new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.8, metalness: 0.1 }));
  const steel = mat('ws-steel', () => new THREE.MeshStandardMaterial({ color: 0x515c6e, metalness: 0.86, roughness: 0.34 }));
  const pegMat = mat('ws-peg', () => new THREE.MeshStandardMaterial({ color: 0x1a222f, roughness: 0.66, metalness: 0.32 }));
  const trayMat = mat('ws-tray', () => new THREE.MeshStandardMaterial({ color: 0x141b26, roughness: 0.6, metalness: 0.4 }));
  const pasteMat = mat('ws-paste', () => new THREE.MeshStandardMaterial({ color: 0xdfe7f4, roughness: 0.5, metalness: 0.1 }));
  const matMat = mat('ws-mat', () => new THREE.MeshStandardMaterial({ color: 0x131d29, roughness: 0.92, metalness: 0.06 }));

  // A worktop wide enough to hold the rig and the tray, kept under the case so
  // the camera never looks along a big floating slab.
  const bench = addBox(group, BENCH.width, BENCH.thickness, BENCH.depth, 0, platformY - 0.045, BENCH.z, benchTop);
  bench.receiveShadow = true;
  addBox(group, BENCH.width + BENCH.lipExtra, BENCH.lip, BENCH.depth + 0.06, 0, platformY - 0.08, BENCH.z, benchEdge);
  // Drawer front on the bench edge.
  addBox(group, 0.92, 0.18, 0.04, 0.5, platformY - 0.19, 0.9, benchEdge);
  addBox(group, 0.3, 0.022, 0.026, 0.5, platformY - 0.12, 0.93, steel);

  // Pegboard behind the bench, with tools hung on it, close to the back so it
  // frames the case rather than standing as a bright wall.
  const peg = addBox(group, PEGBOARD.width, PEGBOARD.height, PEGBOARD.thickness, 0, platformY + PEGBOARD.yOffset, PEGBOARD.z, pegMat);
  peg.receiveShadow = true;
  addBox(group, PEGBOARD.width + 0.06, PEGBOARD.railHeight, 0.06, 0, platformY + 1.03, PEGBOARD.z, steel);
  addBox(group, PEGBOARD.width + 0.06, PEGBOARD.railHeight, 0.06, 0, platformY - 0.02, PEGBOARD.z, steel);
  for (let index = 0; index < PEGBOARD.tools; index += 1) {
    const x = PEGBOARD.toolFirstX + index * PEGBOARD.toolPitch;
    addCylinder(group, 0.005, 0.005, 0.04, x, platformY + 0.82, PEGBOARD.z + 0.025, steel, 10, 'z').castShadow = false;
    addBox(group, 0.04, 0.16 + (index % 3) * 0.04, 0.016, x, platformY + 0.72, PEGBOARD.z + 0.03, steel).castShadow = false;
  }

  // Parts tray, divided into three bins.
  addBox(group, TRAY.width, 0.026, TRAY.depth, TRAY.x, platformY + 0.005, TRAY.z, trayMat);
  addBox(group, TRAY.width, 0.045, 0.014, TRAY.x, platformY + 0.03, TRAY.z - 0.09, trayMat).castShadow = false;
  addBox(group, TRAY.width, 0.045, 0.014, TRAY.x, platformY + 0.03, TRAY.z + 0.09, trayMat).castShadow = false;
  for (const edge of TRAY.binEdges) {
    addBox(group, 0.011, 0.045, TRAY.depth, TRAY.x + edge * TRAY.pitch, platformY + 0.03, TRAY.z, trayMat).castShadow = false;
  }
  // Screwdriver and a thermal paste tube lying in the tray.
  addCylinder(group, 0.01, 0.01, 0.15, TRAY.x - 0.06, platformY + 0.04, TRAY.z, steel, 14, 'x').castShadow = false;
  addCylinder(group, 0.007, 0.007, 0.045, TRAY.x - 0.15, platformY + 0.04, TRAY.z, steel, 12, 'x').castShadow = false;
  addCylinder(group, 0.011, 0.011, 0.08, TRAY.x + 0.16, platformY + 0.045, TRAY.z, pasteMat, 14, 'x').castShadow = false;

  // Anti-static mat under the rig, level with the feet rather than over them.
  addBox(group, MAT.width, MAT.thickness, MAT.depth, 0, platformY - 0.012, 0, matMat).receiveShadow = true;

  return group;
}
