import { getReply, prompts, welcome } from './app.js?v=deca3ea33b';
import { resolveQuestion } from './intent.js?v=93f852f980';

const $ = selector => document.querySelector(selector);
const data = JSON.parse($('#site-data').textContent);
const base = document.body.dataset.base;
const asset = path => base + path.replace(/^\//, '');
const thread = $('.thread');
const log = $('#transcript');
const suggestions = $('#suggestions');
const input = $('#portfolio-question');
const form = $('#portfolio-chat-form');
const shortcuts = $('#shortcuts');
const dialog = $('dialog');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
let context = {};
let pending;
let activeAudio;
let album;
let photoIndex;
let initialPage = document.body.dataset.page;

function el(tag, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function button(name, action) {
  const control = el('button', name);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

function stamp(time = el('time')) {
  const now = new Date();
  time.dateTime = now.toISOString();
  time.textContent = clock.format(now);
  return time;
}

function image(source, alt = '') {
  const img = el('img');
  img.alt = alt;
  img.src = asset(source);
  img.loading = 'lazy';
  return img;
}

function changePhoto(step) {
  photoIndex = (photoIndex + step + album.length) % album.length;
  const { src, title } = album[photoIndex];
  $('.preview').alt = title;
  $('.preview').src = asset(src);
  $('#caption').textContent = album.length === 1 ? title : `${title} · ${photoIndex + 1} / ${album.length}`;
}

function preview(photos, start) {
  album = photos;
  photoIndex = start;
  for (const control of dialog.querySelectorAll('[data-step]')) control.hidden = album.length < 2;
  changePhoto(0);
  dialog.showModal();
}

dialog.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => changePhoto(Number(b.dataset.step))));
dialog.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') changePhoto(-1);
  if (event.key === 'ArrowRight') changePhoto(1);
});
dialog.addEventListener('click', event => {
  if (event.target === dialog || event.target.closest('.close')) dialog.close();
});

function addLinks(parent, links) {
  if (!links?.length) return;
  const row = el('div', 'links');
  for (const [label, url] of links) {
    const a = el('a', '', label);
    a.href = url;
    if (url.startsWith('http')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.append(icon('link'));
    }
    row.append(a);
  }
  parent.append(row);
}

function audioButton(item) {
  const audio = new Audio();
  audio.preload = 'none';
  audio.src = asset(item.audio);
  const control = button('voice', async () => {
    activeAudio?.pause();
    activeAudio = audio;
    audio.currentTime = 0;
    try { await audio.play(); }
    catch { if (control.isConnected) control.textContent = 'Try playing again'; }
  });
  control.append(icon('play'), item.title);
  for (const event of ['playing', 'pause', 'ended']) {
    audio.addEventListener(event, () => control.classList.toggle('playing', !audio.paused));
  }
  return control;
}

function renderMessage(message) {
  if (typeof message === 'string') return el('p', 'bubble', message);
  const bubble = el('div', 'bubble');
  if (message.items) {
    bubble.classList.add('attachments');
    for (const item of message.items) {
      const row = button('attachment', () => send(item.action));
      const words = el('span');
      words.append(el('small', '', item.meta), el('strong', '', item.title));
      row.append(item.image ? image(item.image) : icon('publications'), words, icon('next'));
      bubble.append(row);
    }
  } else if (message.detail) {
    const { title, meta, body, tags, image: src, links } = message.detail;
    bubble.classList.add('detail');
    if (src) {
      const zoom = button('zoom', () => preview([{ src, title }], 0));
      zoom.setAttribute('aria-label', 'Enlarge image');
      zoom.append(image(src));
      bubble.append(zoom);
    }
    bubble.append(el('small', '', meta), el('strong', '', title), el('p', '', body), el('small', '', tags.join(' · ')));
    addLinks(bubble, links);
  } else if (message.photos) {
    bubble.classList.add('photos');
    const photos = message.album.map(p => ({
      src: `assets/experience_img/${p.image}.webp`,
      title: `${p.city}${p.city === p.country ? '' : ', ' + p.country} · ${p.date}`,
    }));
    for (const place of message.photos) {
      const index = message.album.indexOf(place);
      const tile = button('tile', () => preview(photos, index));
      tile.append(image(photos[index].src, photos[index].title), el('span', '', place.city));
      bubble.append(tile);
    }
  } else if (message.audio) {
    bubble.append(audioButton(message));
  } else if (message.lines) {
    bubble.append(el('small', '', message.label));
    for (const text of message.lines) bubble.append(el('p', '', text));
  }
  addLinks(bubble, message.links);
  return bubble;
}

function suggest(options, first = false) {
  suggestions.replaceChildren();
  if (!options.length) return;
  const label = el('span', 'hint', first ? 'Suggested replies' : 'Quick replies');
  label.prepend(icon('reply'));
  suggestions.append(label);
  const group = el('div', first ? 'starters' : 'follow-ups');
  for (const option of options) {
    const choice = button('suggestion', () => send(option));
    if (first) choice.append(icon(option.topic));
    choice.append(option.text);
    group.append(choice);
  }
  suggestions.append(group);
}

function nearEnd() {
  return thread.scrollHeight - thread.scrollTop - thread.clientHeight < 14;
}

function moveToEnd(instant = false, response) {
  // Let short replies settle against the composer. Keep the beginning of a long reply in view.
  const long = response && response.offsetHeight + suggestions.offsetHeight + 46 > thread.clientHeight;
  const top = long ? response.getBoundingClientRect().top -
    thread.getBoundingClientRect().top + thread.scrollTop - 14 : thread.scrollHeight;
  thread.scrollTo({ top, behavior: instant || motion.matches ? 'instant' : 'smooth' });
}
thread.addEventListener('scroll', () => { $('.latest').hidden = nearEnd(); }, { passive: true });
$('.latest').addEventListener('click', () => moveToEnd());

function finish(instant = false) {
  if (!pending) return;
  const { query, timer, indicator } = pending;
  pending = null;
  clearTimeout(timer);
  const { messages, choices } = getReply(query, data);
  context = { choices, items: messages.find(m => m.items)?.items };
  const response = el('div', 'incoming');
  response.append(...messages.map(renderMessage), stamp());
  indicator.replaceWith(response);
  suggest(choices);
  moveToEnd(instant, response);
}

function send(query, instant = false) {
  finish(true);
  const byKeyboard = document.activeElement?.matches('button:focus-visible');
  toggleShortcuts(false);
  suggest([]);
  const turn = el('div', 'turn');
  const user = el('div', 'outgoing');
  const time = stamp();
  time.append(icon('check'));
  user.append(el('p', 'bubble', query.text), time);
  const indicator = el('div', 'bubble typing');
  indicator.setAttribute('aria-label', 'Typing');
  indicator.append(el('i'), el('i'), el('i'));
  turn.append(user, indicator);
  log.append(turn);
  pending = { indicator, query };
  if (instant || motion.matches) finish(true);
  else {
    moveToEnd();
    pending.timer = setTimeout(finish, 390);
  }
  if (byKeyboard && !instant) input.focus({ preventScroll: true });
}

function toggleShortcuts(open) {
  shortcuts.hidden = !open;
  $('.more').setAttribute('aria-expanded', String(open));
}

$('.more').addEventListener('click', () => {
  toggleShortcuts(shortcuts.hidden);
  if (!shortcuts.hidden && $('.more').matches(':focus-visible')) shortcuts.querySelector('button').focus();
});
shortcuts.addEventListener('click', event => {
  const topic = event.target.closest('[data-topic]')?.dataset.topic;
  if (topic) send({ topic, text: prompts[topic] });
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.shortcuts, .more')) toggleShortcuts(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !shortcuts.hidden) {
    toggleShortcuts(false);
    $('.more').focus();
  }
});

function fitInput() {
  const bottom = nearEnd();
  $('.send').disabled = !input.value.trim();
  input.style.height = 'auto';
  input.style.height = input.scrollHeight + 'px';
  if (bottom) moveToEnd(true);
}
input.addEventListener('input', fitInput);
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    form.requestSubmit();
  }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  finish(true);
  const query = resolveQuestion(text, data, context);
  input.value = '';
  fitInput();
  send({ ...query, text, korean: /[가-힣]/.test(text) });
});

function start(topic) {
  clearTimeout(pending?.timer);
  pending = null;
  activeAudio?.pause();
  log.replaceChildren();
  toggleShortcuts(false);
  input.value = '';
  stamp($('.greeting time'));
  context = { choices: welcome.map(topic => ({ topic, text: prompts[topic] })) };
  suggest(context.choices, true);
  fitInput();
  thread.scrollTo({ top: 0, behavior: 'instant' });
  $('.latest').hidden = true;
  if (topic) send({ topic, text: prompts[topic] }, true);
}

function reset() {
  if (initialPage !== 'about' || location.search || location.hash) {
    // All route entrypoints use the same chat. Keep their relative asset base intact.
    const path = initialPage === 'about' ? location.pathname : new URL(base + 'about/', location.href).pathname;
    history.replaceState(null, '', path);
    initialPage = 'about';
    document.body.dataset.page = 'about';
    document.title = 'Chat — Yeo-Gyeong Noh';
  }
  start();
}
$('.new-chat').addEventListener('click', reset);
$('.profile').addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  reset();
});

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  $('.theme').setAttribute('aria-label', label);
  $('.theme').title = label;
}
const themeKey = 'portfolio-v2-theme';
try { setTheme(localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light'); }
catch { setTheme('light'); }
$('.theme').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  try { localStorage.setItem(themeKey, theme); } catch { /* Storage can be disabled. */ }
});

function openingTopic() {
  const hash = location.hash.slice(1);
  if (['games', 'travel'].includes(hash)) return hash;
  const topic = new URLSearchParams(location.search).get('topic');
  if (Object.hasOwn(prompts, topic)) return topic;
  return initialPage === 'about' ? null : initialPage;
}
start(openingTopic());
window.addEventListener('hashchange', () => {
  const topic = openingTopic();
  if (topic) send({ topic, text: prompts[topic] });
});

// Keep the embedded snapshot if the live metrics file is older or unavailable.
fetch(asset('scholar-metrics.json'), { cache: 'no-store' }).then(res => res.ok && res.json()).then(snapshot => {
  if (snapshot.profileId === data.metrics.profileId && Date.parse(snapshot.updatedAt) >= Date.parse(data.metrics.updatedAt) &&
    ['citations', 'hIndex', 'i10Index'].every(key => Number.isSafeInteger(snapshot.metrics?.[key]?.all) && snapshot.metrics[key].all >= 0)) {
    data.metrics = snapshot;
  }
}).catch(() => {});
