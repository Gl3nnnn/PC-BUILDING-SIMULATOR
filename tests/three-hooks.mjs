/**
 * Lets the test runner import the app's modules, which ask for `three`.
 *
 * The browser resolves that name from the import map in index.html. Node has
 * no import map, so this points the same name at the same vendored file.
 * Without it, any test touching a 3D model fails to load.
 */
import { register } from 'node:module';

register('./three-resolve.mjs', import.meta.url);
