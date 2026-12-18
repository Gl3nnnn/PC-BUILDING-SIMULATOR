// Where every cable socket sits on the rig, and how a run gets from one socket
// to the other.
//
// This used to be a block of numbers buried inside the 3D scene file. The
// numbers are case coordinates, so they depend on the case size and the board
// position - which is why the caller hands in a layout rather than the module
// guessing. Keeping the tables and the routing maths here means they can be
// checked without a browser, and a socket in the wrong place is now a failing
// test instead of a cable that ends in mid-air.
//
// Socket positions are plain case coordinates. They face the side glass (their
// normal runs along +x) so from the default side view they read as discs.

/**
 * Every socket the workshop can glow, in case coordinates.
 *
 * @param {{ cpuZ: number }} layout The socket depth, which moves with the case.
 * @returns {Record<string, [number, number, number]>} Socket id to its position.
 */
export function portAnchors(layout) {
  const cpuZ = Number(layout?.cpuZ) || 0;
  return {
    'psu-24pin': [0.1, -0.235, -0.17],
    'psu-eps': [0.1, -0.26, -0.12],
    'psu-pcie': [0.1, -0.285, -0.16],
    'psu-12v': [0.1, -0.285, -0.09],
    'psu-sata': [0.1, -0.31, -0.2],
    'board-24pin': [-0.19, 0.02, 0.155],
    'board-eps': [-0.19, 0.345, -0.3],
    'board-cpu-fan': [-0.19, 0.325, -0.065],
    'board-pump': [-0.19, 0.3, -0.24],
    'board-fan-header': [-0.19, -0.135, 0.13],
    'board-sata': [-0.19, -0.12, -0.26],
    'board-front': [-0.19, -0.175, 0.16],
    'gpu-pcie': [0.15, 0.055, -0.28],
    'gpu-12v': [0.15, 0.055, -0.28],
    'drive-sata-power': [0.02, -0.19, -0.16],
    'drive-sata-data': [0.02, -0.18, -0.11],
    'case-front': [0.09, -0.09, 0.37],
    'cooler-fan': [-0.13, 0.3, cpuZ + 0.09],
    'cooler-pump': [-0.16, 0.3, cpuZ],
    'fans-hub': [0.05, 0.05, 0.31],
    'radiator-fans': [0.0, 0.54, 0.0],
  };
}

/**
 * Cable ids and the two sockets each one joins.
 *
 * Kept here rather than imported from the rules module so the 3D layer never
 * pulls in the build rules and makes a cycle through build.js.
 */
export const CABLE_ENDS = {
  atx24: { from: 'psu-24pin', to: 'board-24pin' },
  eps8: { from: 'psu-eps', to: 'board-eps' },
  'gpu-pcie': { from: 'psu-pcie', to: 'gpu-pcie' },
  'gpu-12v': { from: 'psu-12v', to: 'gpu-12v' },
  'sata-power': { from: 'psu-sata', to: 'drive-sata-power' },
  'sata-data': { from: 'board-sata', to: 'drive-sata-data' },
  'front-panel': { from: 'case-front', to: 'board-front' },
  'cpu-fan': { from: 'cooler-fan', to: 'board-cpu-fan' },
  'case-fan': { from: 'fans-hub', to: 'board-fan-header' },
  'aio-pump': { from: 'cooler-pump', to: 'board-pump' },
  'aio-radiator': { from: 'radiator-fans', to: 'board-fan-header' },
};

/**
 * The four control points one cable follows, from its first socket to its last.
 *
 * Two waypoints sit between the ends: one dropping toward the power bay, one
 * hugging the rear wall. Following the board's surface keeps a run looking
 * routed instead of floating across the open glass.
 *
 * @param {string} fromId Socket id the cable leaves.
 * @param {string} toId Socket id the cable reaches.
 * @param {{ cpuZ: number, boardX: number, boardRearZ: number }} layout
 *   Where the board sits in this case.
 * @returns {number[][] | null} Four [x, y, z] points, or null if a socket is unknown.
 */
export function cableRoute(fromId, toId, layout) {
  const anchors = portAnchors(layout);
  const from = anchors[fromId];
  const to = anchors[toId];
  if (!from || !to) return null;

  const boardX = Number(layout?.boardX) || 0;
  const boardRearZ = Number(layout?.boardRearZ) || 0;

  const [ax, ay, az] = from;
  const [bx, by, bz] = to;

  // Midway between the two ends, then pulled back behind the board.
  const dropX = Math.min(ax + (bx - ax) * 0.5, boardX + 0.05);
  const dropZ = Math.min(az + (bz - az) * 0.5, boardRearZ + 0.16);
  const dropY = Math.min(ay, by) - 0.02;

  // The last turn: it comes in behind the board rather than across the glass.
  const turnX = Math.min(bx, boardX + 0.06);
  const turnZ = Math.min(bz, boardRearZ + 0.14);

  return [
    [ax, ay, az],
    [dropX, dropY, dropZ],
    [turnX, by, turnZ],
    [bx, by, bz],
  ];
}

/**
 * Pull one point back inside the chassis shell.
 *
 * Catmull-Rom overshoots between control points, so every point - and the curve
 * that follows it - is clamped to the interior before the tube is built.
 *
 * @param {{ x: number, y: number, z: number }} vector The point, edited in place.
 * @param {{ x: number, y: number, z: number }} limit Half the interior, per axis.
 * @returns {{ x: number, y: number, z: number }} The same object, clamped.
 */
export function clampCablePoint(vector, limit) {
  vector.x = Math.max(-limit.x, Math.min(limit.x, vector.x));
  vector.y = Math.max(-limit.y, Math.min(limit.y, vector.y));
  vector.z = Math.max(-limit.z, Math.min(limit.z, vector.z));
  return vector;
}

/**
 * The interior a cable must stay inside, from the outer case size.
 *
 * @param {{ width: number, height: number, depth: number }} caseSize
 * @param {number} [wall] How far the shell sits from the outer size.
 * @returns {{ x: number, y: number, z: number }} Half the interior, per axis.
 */
export function cableLimit(caseSize, wall = 0.055) {
  return {
    x: caseSize.width / 2 - wall,
    y: caseSize.height / 2 - wall,
    z: caseSize.depth / 2 - wall,
  };
}
