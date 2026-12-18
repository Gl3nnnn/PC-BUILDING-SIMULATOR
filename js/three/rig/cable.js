/**
 * Cable drawing: a braided sleeve instead of a smooth tube, with a real
 * connector head on each end.
 *
 * The rig used to draw every cable as a plain cylinder with one flat colour and
 * two identical grey blocks as plugs, so a run of cables read as a bundle of
 * plastic rods. Real cable is a woven sleeve: the surface catches light in fine
 * diagonal ridges, and each connector is a body plus a strain-relief boot where
 * the wire enters it.
 *
 * The braid is generated as a texture here rather than imported from the
 * surface kit, so this module works in a test with no canvas and the scene can
 * build a cable before any lighting exists.
 */
import * as THREE from 'three';

const BRAID_TILE = 64;

/**
 * Draw one tile of diagonal sleeve weave.
 *
 * Two sets of ridges cross at right angles, which is what makes a sleeve look
 * woven rather than ribbed. Brightness is left to the paint helper so a pale
 * and a dark sleeve share the same pattern.
 *
 * @param {(x: number, y: number) => string} paint Colour for a pixel.
 * @returns {THREE.CanvasTexture|null} The weave, or null with no canvas.
 */
function braidTexture(paint) {
  const canvas = globalThis.document?.createElement?.('canvas');
  if (!canvas) return null;
  canvas.width = BRAID_TILE;
  canvas.height = BRAID_TILE;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;

  // Flat base, then one diagonal pass each way, then a highlight down the
  // centre of every strand so the weave catches light.
  ctx.fillStyle = paint(0, 0);
  ctx.fillRect(0, 0, BRAID_TILE, BRAID_TILE);
  for (let d = -BRAID_TILE; d < BRAID_TILE * 2; d += 4) {
    ctx.strokeStyle = paint(0, 1);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + BRAID_TILE, BRAID_TILE);
    ctx.stroke();
    ctx.strokeStyle = paint(1, 0);
    ctx.beginPath();
    ctx.moveTo(d, BRAID_TILE);
    ctx.lineTo(d + BRAID_TILE, 0);
    ctx.stroke();
  }
  for (let d = -BRAID_TILE; d < BRAID_TILE * 2; d += 4) {
    ctx.strokeStyle = paint(1, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(d + 1, 0);
    ctx.lineTo(d + 1 + BRAID_TILE, BRAID_TILE);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // The weave runs along the cable, so it is repeated far more across length
  // than around the tube. A single tile stretched over the run looks smeared.
  texture.repeat.set(48, 1.5);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * A sleeve material for one colour.
 *
 * Kept matte on purpose: a glossy cable picks up the studio light and reads as
 * a metal rod instead of fabric-covered wire.
 *
 * @param {number|string} color Sleeve colour.
 * @returns {THREE.MeshStandardMaterial} The material, textured when possible.
 */
export function sleeveMaterial(color) {
  const base = new THREE.Color(color);
  const lift = (amount) => {
    const c = base.clone();
    c.offsetHSL(0, 0, amount);
    return `#${c.getHexString()}`;
  };
  const texture = braidTexture((across, along) => {
    if (across && along) return lift(0.16);
    if (across) return lift(0.1);
    if (along) return lift(0.05);
    return lift(-0.02);
  });

  const material = new THREE.MeshStandardMaterial({
    color: texture ? 0xffffff : base,
    roughness: 0.86,
    metalness: 0.06,
    envMapIntensity: 0.3,
  });
  if (texture) {
    material.map = texture;
    material.userData.sleeveTexture = texture;
  }
  return material;
}

/**
 * A sleeve radius that stays inside the chassis.
 *
 * @param {number} radius Asked-for radius.
 * @returns {number} The radius after clamping.
 */
function safeRadius(radius) {
  return Math.min(radius, 0.0085);
}

/**
 * Build one cable: a clamped braided tube plus a connector on each end.
 *
 * @param {object} options
 * @param {THREE.Vector3[]} options.control Control points, in case space.
 * @param {number} [options.radius] Tube radius in metres.
 * @param {number|string} [options.color] Sleeve colour.
 * @param {(v: THREE.Vector3) => THREE.Vector3} [options.clamp] Keeps the run
 *   inside the shell. Without it the spline can overshoot through a panel.
 * @param {THREE.Material} [options.sharedMaterial] Reuse one sleeve for a set.
 * @returns {{group: THREE.Group, sleeve: THREE.Mesh, plugs: THREE.Object3D[]}}
 *   The assembled cable, its sleeve mesh and its two connector heads.
 */
export function buildCable({
  control,
  radius = 0.0075,
  color = 0x14181f,
  clamp = (v) => v,
  sharedMaterial = null,
}) {
  const group = new THREE.Group();
  group.name = 'cable';

  const clamped = control.map((point) => clamp(point.clone()));
  const curve = new THREE.CatmullRomCurve3(clamped);
  // Sample the curve and pull every sample inside the shell: the spline
  // overshoots between control points, and that is what makes a run cut
  // through the side panel.
  const samples = curve.getPoints(48).map((point) => clamp(point));
  const safe = new THREE.CatmullRomCurve3(samples);
  const tubeRadius = safeRadius(radius);

  const geometry = new THREE.TubeGeometry(safe, 48, tubeRadius, 10, false);
  const material = sharedMaterial ?? sleeveMaterial(color);
  const sleeve = new THREE.Mesh(geometry, material);
  sleeve.name = 'sleeve';
  sleeve.castShadow = true;
  sleeve.receiveShadow = true;
  group.add(sleeve);

  // The plugs point along the cable at each end. A connector that ignores the
  // wire's direction reads as a block dropped on a socket.
  const plugs = [];
  for (const [index, t] of [[0, 0], [1, 1]]) {
    const head = connectorHead({
      at: safe.getPointAt(t),
      facing: safe.getTangentAt(t).multiplyScalar(index === 0 ? -1 : 1),
      radius: tubeRadius,
    });
    plugs.push(head);
    group.add(head);
  }

  return { group, sleeve, plugs };
}

/**
 * One connector: a body, a collar and a rubber boot over the sleeve.
 *
 * @param {object} options
 * @param {THREE.Vector3} options.at Where the plug sits.
 * @param {THREE.Vector3} options.facing Direction the cable leaves the plug.
 * @param {number} options.radius Sleeve radius, used to size it all.
 * @returns {THREE.Group} The connector group, facing the cable.
 */
function connectorHead({ at, facing, radius }) {
  const head = new THREE.Group();
  head.name = 'plug';
  head.position.copy(at);

  // Aim the group's +z along the cable so the stack of parts lines up.
  const direction = facing.clone();
  if (direction.lengthSq() < 1e-9) direction.set(0, -1, 0);
  direction.normalize();
  const quaternion = new THREE.Quaternion();
  quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
  head.quaternion.copy(quaternion);

  const scale = Math.max(radius, 0.006);
  const shell = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.62, metalness: 0.28 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.95, metalness: 0.02 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(scale * 3.1, scale * 4.2, scale * 3.4), shell);
  body.name = 'plug-body';
  body.position.z = -scale * 1.1;
  body.castShadow = true;
  head.add(body);

  // Adapter collar: the ring where a modular cable plugs into its connector.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(scale * 1.5, scale * 1.5, scale * 1.2, 12), shell);
  collar.name = 'plug-collar';
  collar.rotation.x = Math.PI / 2;
  collar.position.z = scale * 1.1;
  collar.castShadow = true;
  head.add(collar);

  // Strain relief: the soft cone where the sleeve enters the plug.
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.9, scale * 1.45, scale * 2.4, 12), rubber);
  boot.name = 'plug-boot';
  boot.rotation.x = Math.PI / 2;
  boot.position.z = scale * 2.8;
  boot.castShadow = true;
  head.add(boot);

  return head;
}
