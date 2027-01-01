/* Icons: 24 box, 1.5 line. The part with class l lights up. */
export const IC: Record<string, string> = {
  up: '<path d="M5.5 14.5 12 8l6.5 6.5"/>',
  down: '<path d="M5.5 9.5 12 16l6.5-6.5"/>',
  stop: '<rect class="l" x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  play: '<path class="l" d="M8 5v14l11-7z"/>',
  pause: '<path class="l" d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z"/>',
  prev: '<path class="l" d="M18 6v12l-9-6z"/><path d="M6 6v12"/>',
  next: '<path class="l" d="M6 6v12l9-6z"/><path d="M18 6v12"/>',
  sound:
    '<path class="l" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9c1.6 1.8 1.6 4.2 0 6M18.5 6.5c3 3.2 3 7.8 0 11"/>',
  floor: '<path class="l" d="M8.5 3.5h7l2.8 7H5.7z"/><path d="M12 10.5v10M8.5 20.5h7"/>',
  shelf: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path class="l" d="M4 9.2h16v5.6H4z"/>',
  pendant: '<path d="M12 3v5M4.5 20.5h15"/><path class="l" d="M5 15c0-4 3-7 7-7s7 3 7 7z"/>',
  wave: '<path d="M3.5 9.5c2.8-3.6 5.7-3.6 8.5 0s5.7 3.6 8.5 0M3.5 15.5c2.8-3.6 5.7-3.6 8.5 0s5.7 3.6 8.5 0"/>',
  desk: '<path d="M3.5 8.5h17M5.5 8.5v11M18.5 8.5v11"/><path class="l" d="M12 8.5h6.5v5H12z"/>',
  tv: '<rect class="l" x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M8.5 20h7"/>',
  pad: '<path class="l" d="M8 7.5h8c3 0 4.5 3.2 4.9 7.2.2 3-2.7 3.6-4.3 1.5l-1-1.2H8.4l-1 1.2c-1.6 2.1-4.5 1.5-4.3-1.5C3.5 10.7 5 7.5 8 7.5z"/><path d="M8.2 9.8v3M6.7 11.3h3M15.6 11.3h.01"/>',
  star: '<path class="l" d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  drop: '<path class="l" d="M12 3.5c3.6 4.2 6 7.2 6 10.4a6 6 0 0 1-12 0c0-3.2 2.4-6.2 6-10.4z"/>',
  moon: '<path class="l" d="M19.8 14.3A8.2 8.2 0 0 1 9.7 4.2a8.2 8.2 0 1 0 10.1 10.1z"/>',
  film: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path class="l" d="M10.3 9.2v5.6l4.6-2.8z"/>',
  sun: '<circle class="l" cx="12" cy="12" r="4"/><path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3"/>',
  wash: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><circle class="l" cx="12" cy="13.3" r="4"/><path d="M7.8 6.6h.01M10.4 6.6h.01"/>',
  robot: '<circle cx="12" cy="12" r="8.5"/><circle class="l" cx="12" cy="9.2" r="2.4"/><path d="M6.6 16.2h10.8"/>',
  cloud:
    '<circle class="l" cx="8.6" cy="8.4" r="3.4"/><path d="M8.4 19.5h9a3.6 3.6 0 0 0 .5-7.2 5.2 5.2 0 0 0-9.9 1.1 3.1 3.1 0 0 0 .4 6.1z"/>',
  rain: '<path d="M8 14.5h9a3.6 3.6 0 0 0 .5-7.2A5.2 5.2 0 0 0 7.6 8.4 3.1 3.1 0 0 0 8 14.5z"/><path class="l" d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>',
  cat: '<path class="l" d="M5 4.5l4 2.7a11 11 0 0 1 6 0l4-2.7v8.6c0 3.9-3.1 6.9-7 6.9s-7-3-7-6.9z"/><path d="M9.3 12.2h.01M14.7 12.2h.01M12 15.2v.6"/>',
  lock: '<rect class="l" x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9"/>',
  unlock: '<rect class="l" x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 7.6-1.7"/>',
  bin: '<path class="l" d="M6 7.5h12l-1 13H7z"/><path d="M4 7.5h16M9.5 7.5V4h5v3.5"/>',
  bulb: '<path class="l" d="M9 16.5c0-2-3-3.2-3-7a6 6 0 0 1 12 0c0 3.8-3 5-3 7z"/><path d="M9.5 20h5"/>',
  sofa: '<path d="M5.5 11V8a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3"/><path class="l" d="M3.5 12.8a2 2 0 0 1 4 0v1.7h9v-1.7a2 2 0 0 1 4 0v5.7h-17z"/>',
  plug: '<path d="M9 3.5v4M15 3.5v4M12 16.5v4"/><path class="l" d="M6 7.5h12v3.5a6 5.5 0 0 1-12 0z"/>',
  load: '<path d="M12 3.8v10.4M7.8 10.2l4.2 4.2 4.2-4.2"/><path class="l" d="M4.5 18h15v2.5h-15z"/>',
  overcast: '<path d="M8 17.5h9a3.6 3.6 0 0 0 .5-7.2A5.2 5.2 0 0 0 7.6 11.4 3.1 3.1 0 0 0 8 17.5z"/>',
  snow: '<path d="M8 14.5h9a3.6 3.6 0 0 0 .5-7.2A5.2 5.2 0 0 0 7.6 8.4 3.1 3.1 0 0 0 8 14.5z"/><path d="M8.5 18v.01M12.5 20.5v.01M16.5 18v.01M12.5 17.2v.01"/>',
  fog: '<path d="M8 14.5h9a3.6 3.6 0 0 0 .5-7.2A5.2 5.2 0 0 0 7.6 8.4 3.1 3.1 0 0 0 8 14.5z"/><path d="M6 17.8h12M8.5 20.8h8"/>',
  storm:
    '<path d="M8 14.5h9a3.6 3.6 0 0 0 .5-7.2A5.2 5.2 0 0 0 7.6 8.4 3.1 3.1 0 0 0 8 14.5z"/><path class="l" d="M13 13.5l-2.6 4h3.2l-2.2 3.6"/>',
  wind: '<path d="M3.5 9.5h10.2a2.8 2.8 0 1 0-2.7-3.6M3.5 13.5h14.2a2.8 2.8 0 1 1-2.7 3.6M3.5 17.5h7.5"/>',
  door: '<path d="M4 20.5h16"/><path class="l" d="M6.5 20.5v-17h11v17z"/><path d="M14.3 12.2h.01"/>',
  house: '<path d="M3.8 11.6 12 4.5l8.2 7.1M6 10v10h12V10"/><path class="l" d="M10 20v-5.3h4V20z"/>',
  pylon: '<path d="M7.5 20.5 11 3.5h2l3.5 17M5 8.5h14M6.8 12.7h10.4M8.9 13l6.3 5M15.1 13l-6.3 5"/>',
  battery:
    '<rect x="3.5" y="7.5" width="15" height="9" rx="2"/><path d="M21 10.5v3"/><path class="l" d="M6 10h6v4H6z"/>',
};

/** One of our drawings by name, or any icon Home Assistant knows when the name has a colon (mdi:sofa). */
export const icon = (name: string): string =>
  name.includes(":")
    ? `<ha-icon class="ic" icon="${name.replace(/[^\w:-]/g, "")}" aria-hidden="true"></ha-icon>`
    : `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[name] ?? IC.bulb}</svg>`;
