export const $ = selector => document.querySelector(selector);

export function icon(name) {
  return '<svg class="icon icon-' + name + '" aria-hidden="true"><use href="assets/ui/icons.svg#' + name + '"/></svg>';
}

export function escapeText(value) {
  const node = document.createElement('span');
  node.textContent = value;
  return node.innerHTML.replaceAll('"', '&quot;');
}

export function time(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export function waveform(sound, pad = {}) {
  const scale = sound.peaks.length / sound.duration;
  const start = Math.floor((pad.start ?? 0) * scale);
  const end = Math.ceil((pad.end ?? sound.duration) * scale);
  const bars = sound.peaks.slice(start, end).map((height, i) => {
    const y = Math.max(2, height);
    return 'M' + (i * 4 + 2) + ' ' + (100 - y) + 'v' + (y * 2);
  });
  return '<svg data-color="' + sound.color + '" class="wave" aria-hidden="true" viewBox="0 0 ' +
    (bars.length * 4) + ' 200" preserveAspectRatio="none"><path d="' + bars.join('') + '"/></svg>';
}

let timeout;
export function notify(message) {
  clearTimeout(timeout);
  const status = $('#message');
  status.hidden = false;
  status.textContent = message;
  timeout = setTimeout(() => { status.hidden = true; }, 3800);
}

export function slider(input, value) {
  input.value = value;
  input.style.setProperty('--value', value + '%');
  input.setAttribute('aria-valuetext', value + '%');
}
