/**
 * The resolver behind tests/three-hooks.mjs: points `three` at the vendored copy.
 */
export async function resolve(specifier, context, next) {
  if (specifier === 'three') {
    return {
      url: new URL('../vendor/three.module.min.js', import.meta.url).href,
      shortCircuit: true,
    };
  }
  return next(specifier, context);
}
