/**
 * The mode switcher, rendered in the header and on the home page.
 *
 * Three modes, one control. Clicking a mode both records it as the active
 * preference and jumps to the page that mode belongs to, so the button always
 * does something visible.
 */

import { MODES, getActiveModeId, modeForRoute } from '../core/mode.js';
import { icon } from './icons.js';
import { escapeHtml } from '../core/format.js';

/* The chip follows the page you are on, so opening Career by any route always
   highlights Career. Only when the route belongs to no mode does the stored
   preference decide, which is what keeps a free build's last mode honest. */
export function modeSwitchHTML(route = '') {
  const picked = modeForRoute(route) || getActiveModeId();
  return MODES.map((mode) => `
    <button
      class="mode-chip ${mode.id === picked ? 'is-active' : ''}"
      type="button"
      data-action="set-mode"
      data-mode="${mode.id}"
      aria-pressed="${mode.id === picked ? 'true' : 'false'}"
      title="${escapeHtml(mode.tagline)}"
    >${icon(mode.icon, 14)}<span class="mode-chip-label">${escapeHtml(mode.title)}</span></button>
  `).join('');
}

export function modeCardsHTML(route = '') {
  const picked = modeForRoute(route) || getActiveModeId();
  return MODES.map((mode) => `
    <article class="mode-card ${mode.id === picked ? 'is-active' : ''}">
      <span class="mode-card-icon">${icon(mode.icon, 22)}</span>
      <div class="mode-card-body">
        <p class="mode-card-kicker">${escapeHtml(mode.tagline)}</p>
        <h3>${escapeHtml(mode.title)}</h3>
        <p>${escapeHtml(mode.blurb)}</p>
      </div>
      <a class="btn ${mode.id === picked ? 'btn--primary' : 'btn--ghost'} btn--sm" href="${mode.route}" data-mode-link="${mode.id}">
        <span>${escapeHtml(mode.cta)}</span>${icon('arrowRight', 14)}
      </a>
    </article>
  `).join('');
}

export function hydrateModeSwitch(root, route = '') {
  const host = root?.querySelector?.('#mode-switch');
  if (host) host.innerHTML = modeSwitchHTML(route);
}
