/**
 * Empty-bay markers for the guided assembly steps.
 *
 * Each step of the assembly guide owns a spot on the rig, drawn as a ring that
 * faces the side glass so from the default view it reads as a circle over the
 * bay the next part belongs in. This module owns the table of spots and the
 * rule that decides what each one looks like; the scene keeps the geometry.
 *
 * Nothing here touches three.js, so the layout and the colour rule can be
 * checked without a renderer.
 */

/** Amber for the step you are on, green for one already done, blue for later. */
export const BAY_COLORS = {
  current: 0xf5a524,
  done: 0x22c55e,
  waiting: 0x38bdf8,
};

/**
 * Where each assembly step's marker sits, in case coordinates.
 *
 * `c` is the layout bag the scene already computes: the case size, the board
 * box and the CPU, memory and card anchors. Every number is relative to those,
 * so moving the board moves its markers with it instead of leaving them behind.
 */
export function bayLayout(c) {
  const boardDepth = c.boardFrontZ - c.boardRearZ;
  const boardMidZ = c.boardRearZ + boardDepth / 2;

  return [
    { id: 'case', x: 0, y: -c.caseH / 2 + 0.08, z: 0.02, radius: 0.115 },
    { id: 'standoffs', x: c.boardX, y: c.boardY, z: boardMidZ, radius: 0.055 },
    { id: 'cpu', x: c.boardX + 0.045, y: c.cpuY, z: c.cpuZ, radius: 0.032 },
    { id: 'ram', x: c.boardX + 0.06, y: 0.27, z: c.dimmZ0 + c.dimmPitch * 1.5, radius: 0.05 },
    { id: 'paste', x: c.boardX + 0.09, y: c.cpuY + 0.03, z: c.cpuZ, radius: 0.03 },
    { id: 'cooler', x: c.boardX + 0.11, y: c.cpuY + 0.08, z: c.cpuZ, radius: 0.062 },
    { id: 'mount', x: c.boardX, y: c.boardY - 0.16, z: boardMidZ, radius: 0.05 },
    { id: 'storage', x: c.boardX + 0.05, y: 0.11, z: c.boardRearZ + 0.2, radius: 0.04 },
    { id: 'gpu', x: 0, y: c.gpuY, z: c.gpuRearZ + 0.18, radius: 0.075 },
    { id: 'psu', x: c.boardX + 0.26, y: -0.28, z: -0.16, radius: 0.06 },
    { id: 'power', x: c.boardX + 0.02, y: 0.36, z: c.boardRearZ - 0.02, radius: 0.038 },
    { id: 'front', x: c.boardX + 0.03, y: -0.06, z: c.boardFrontZ - 0.07, radius: 0.032 },
    { id: 'fans', x: 0, y: 0.16, z: c.caseD / 2 - 0.1, radius: 0.07 },
  ];
}

/**
 * How one bay marker should look for the current step.
 *
 * A finished bay keeps a dim ring so the work already done still reads on the
 * rig, and the one you are on glows amber and gains its halo. A bay not reached
 * yet sits faint blue.
 */
export function markerVisual(id, step = {}) {
  const done = Array.isArray(step.done) ? step.done : [];
  const isDone = done.includes(id);
  const isCurrent = id === (step.stepId || '');

  return {
    ringVisible: !isDone || isCurrent,
    haloVisible: isCurrent,
    color: isCurrent ? BAY_COLORS.current : isDone ? BAY_COLORS.done : BAY_COLORS.waiting,
    ringOpacity: isCurrent ? 0.85 : isDone ? 0.16 : 0.22,
    haloOpacity: isCurrent ? 0.18 : 0.06,
  };
}

/**
 * The slow breath on the current bay's halo, so the step you are on is the
 * thing that draws the eye. Returns the scale and opacity for a given time in
 * seconds.
 */
export function haloPulse(time) {
  const wave = Math.sin(time * 2.4);

  return {
    scale: 1 + wave * 0.08,
    opacity: 0.1 + (wave * 0.5 + 0.5) * 0.12,
  };
}
