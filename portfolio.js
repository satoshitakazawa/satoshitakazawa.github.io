'use strict';

const select = selector => document.querySelector(selector);
const padded = value => String(value).padStart(2, '0');
const list = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];

function element(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function setText(selector, text) {
  if (text != null) select(selector).textContent = text;
}

function safeUrl(value, allowMail = false) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim(), location.href);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url;
    if (allowMail && url.protocol === 'mailto:') return url;
  } catch { /* An incomplete URL has no link or player. */ }
  return null;
}

// Build player URLs from known path shapes. Editable fields are never HTML.
function videoPlayer(value, background = false) {
  const source = safeUrl(value);
  if (!source || !/^https?:$/.test(source.protocol)) return null;
  const path = source.pathname.split('/').filter(Boolean);
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(source.hostname)) {
    const [id, privateHash] = path[0] === 'video' ? path.slice(1) : path;
    if (!/^\d+$/.test(id || '')) return null;
    const embed = new URL('https://player.vimeo.com/video/' + id);
    const hash = source.searchParams.get('h') || privateHash;
    if (/^[a-z\d]+$/i.test(hash || '')) embed.searchParams.set('h', hash);
    if (background) {
      for (const [key, val] of Object.entries({background: 1, autoplay: 1, loop: 1, muted: 1, playsinline: 1, keyboard: 0})) {
        embed.searchParams.set(key, val);
      }
    }
    return embed;
  }
  const short = source.hostname === 'youtu.be';
  if (!short && !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(source.hostname)) return null;
  let video;
  if (short) video = path[0];
  else if (path[0] === 'watch') video = source.searchParams.get('v');
  else if (['embed', 'shorts', 'live'].includes(path[0])) video = path[1];
  const playlist = source.searchParams.get('list');
  const hasVideo = /^[\w-]{11}$/.test(video || '') && video !== 'videoseries';
  const hasPlaylist = /^[\w-]{10,}$/.test(playlist || '');
  if (!hasVideo && !hasPlaylist) return null;
  const embed = new URL('https://www.youtube-nocookie.com/embed/' + (hasVideo ? video : 'videoseries'));
  if (hasPlaylist) embed.searchParams.set('list', playlist);
  if (background) {
    for (const key of ['autoplay', 'mute', 'loop', 'playsinline']) embed.searchParams.set(key, '1');
    embed.searchParams.set('controls', '0');
    embed.searchParams.set('disablekb', '1');
    if (hasVideo && !hasPlaylist) embed.searchParams.set('playlist', video);
  }
  return embed;
}

function setPlayer(container, url, title, background = false) {
  container.hidden = !url;
  if (!url) {
    container.replaceChildren();
    return;
  }
  let frame = container.querySelector('iframe');
  if (!frame) {
    frame = element('iframe');
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.loading = background ? 'eager' : 'lazy';
    frame.allowFullscreen = true;
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    if (background) frame.tabIndex = -1;
    container.append(frame);
  }
  frame.title = title;
  if (frame.src !== url.href) frame.src = url.href;
}

function linkFor(label, value, external = false) {
  const url = safeUrl(value, true);
  if (!url || !label) return null;
  const link = element('a', '', label);
  link.href = url.href;
  if (external) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  return link;
}

let lightboxCredit = 'S.TAKAZAWA';
function renderSite(site) {
  const fields = {
    title: site.pageTitle,
    '.brand': site.brand,
    '#menuBtn > span:last-child': site.menuLabel,
    '#menuClose > span:last-child': site.closeLabel,
    '#menuOverlay .footer > :first-child': site.menuName,
    '#menuOverlay .footer > :last-child': site.menuYear,
    '.hero-band .name': site.heroName,
    '.hero-band .meta b': site.heroRole,
    '.hero-band .meta .dim': site.heroStudios,
    '.about-name': site.aboutName,
    '.about-role': site.aboutRole,
    '.about-line:not(.dim)': site.aboutStudios,
    '.about-line.dim': site.aboutLocations,
    'footer > :first-child': site.footerLeft,
    'footer > :last-child': site.footerRight
  };
  for (const [selector, text] of Object.entries(fields)) setText(selector, text);
  lightboxCredit = site.lightboxCredit ?? lightboxCredit;
  if (site.closeLabel != null) {
    select('#lbClose').textContent = site.closeLabel + ' ✕';
    select('#menuClose').setAttribute('aria-label', site.closeLabel);
  }
  if (site.menuLabel != null) select('#menuBtn').setAttribute('aria-label', site.menuLabel);
  const menu = list(site.nav).map(item => linkFor(item.label, item.url)).filter(Boolean);
  select('#menuOverlay nav').replaceChildren(...menu);
  select('.hero-band .tag').replaceChildren(site.reelLabel || '', element('br'), site.reelYear || '');
  const reel = videoPlayer(site.reelUrl, true);
  setPlayer(select('.hero-video'), reel, (site.heroName || site.pageTitle || '') + ' — Demo Reel', true);
  select('.hero').classList.toggle('without-reel', !reel);

  const email = select('.about-email');
  const address = typeof site.email === 'string' ? site.email.trim() : '';
  email.hidden = !address;
  email.textContent = address;
  if (address) email.href = 'mailto:' + encodeURIComponent(address).replace('%40', '@');
  else email.removeAttribute('href');
  const socials = list(site.socials).map(item => linkFor(item.label, item.url, true)).filter(Boolean);
  const channel = linkFor(site.youtubeTitle || 'YouTube', site.youtubeChannel, true);
  if (channel) socials.push(channel);
  const socialBar = select('.about-socials');
  socialBar.replaceChildren(...socials);
  socialBar.hidden = socials.length === 0;
  const channelEmbed = videoPlayer(site.youtubeVideo);
  setPlayer(select('.channel-player'), channelEmbed, site.youtubeTitle || 'YouTube');
}

function sectionHeading(id, title, count, unit, period) {
  const section = document.getElementById(id);
  const header = section.querySelector('.section-label');
  header.querySelector('.title-box').textContent = title || '';
  section.dataset.screenLabel = header.querySelector('.num-box').textContent + ' ' + (title || '');
  header.querySelector('.count-box').replaceChildren(
    element('b', '', padded(count)), ' ' + (unit || '') + (period ? ' / ' + period : '')
  );
}

function titleFromMedia(url) {
  let name = url.pathname.split('/').pop() || '';
  try { name = decodeURIComponent(name); } catch { /* Keep literal filenames with malformed escapes. */ }
  return name.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ').trim() || 'Untitled';
}

function galleryFiles(item) {
  // Older content stores one image; new groups store their media in display order.
  const files = new Map();
  const legacyImage = safeUrl(item.image);
  if (legacyImage) files.set(legacyImage.href, legacyImage);
  const paths = Array.isArray(item.files) ? item.files : [item.files];
  for (const path of paths) {
    const url = safeUrl(path);
    if (url && /\.(?:jpe?g|png|webp|gif|avif|mp4)$/i.test(url.pathname)) files.set(url.href, url);
  }
  return files.values();
}

function galleryTile(item, url, index, viewLabel) {
  const title = item.title?.trim() || titleFromMedia(url);
  const description = item.alt?.trim() || title;
  const tile = element('a', 'tile reveal');
  tile.classList.toggle('wide', item.wide === true);
  tile.href = url.href;
  tile.dataset.img = String(index);

  let preview;
  if (/\.mp4$/i.test(url.pathname)) {
    tile.dataset.video = url.href;
    tile.setAttribute('aria-label', 'Play video: ' + description);
    preview = element('video');
    preview.muted = true;
    preview.playsInline = true;
    preview.preload = 'metadata';
    preview.setAttribute('aria-hidden', 'true');
    const firstFrame = new URL(url.href);
    if (!firstFrame.hash) firstFrame.hash = 't=0.001';
    preview.dataset.preview = firstFrame.href;
    if (!('IntersectionObserver' in window)) preview.src = firstFrame.href;
  } else {
    preview = element('img');
    preview.loading = 'lazy';
    preview.src = url.href;
    preview.alt = description;
  }
  const label = element('div', 'overlay');
  label.append(element('span', '', title), element('span', 'view', viewLabel));
  tile.append(element('span', 'num', padded(index + 1)), preview, label);
  return tile;
}

function renderWorks(works) {
  const gallery = select('.gallery');
  const columns = ['1', '2', '3', '4'].includes(String(works.columns)) ? Number(works.columns) : 3;
  gallery.style.setProperty('--columns', columns);
  gallery.style.setProperty('--wide-span', Math.min(2, columns));
  const ratio = { square: '1', portrait: '0.8', landscape: String(16 / 9) }[works.aspect];
  if (ratio) gallery.style.setProperty('--tile-ratio', ratio);
  else gallery.style.removeProperty('--tile-ratio');
  gallery.dataset.fit = works.fit === 'contain' ? 'contain' : 'cover';
  gallery.style.setProperty('--tile-fit', gallery.dataset.fit);
  const tiles = [];
  for (const item of list(works.items)) {
    for (const url of galleryFiles(item)) {
      tiles.push(galleryTile(item, url, tiles.length, works.viewLabel));
    }
  }
  gallery.replaceChildren(...tiles);
  sectionHeading('works', works.title, tiles.length, works.unit, works.period);
  observeReveals(gallery);
}

function renderExperience(experience) {
  const jobs = list(experience.jobs);
  select('.cv-list').replaceChildren(...jobs.map(job => {
    const dates = element('div', 'cv-date', job.dates);
    dates.append(element('br'), element('span', '', job.city));
    const films = element('ul', 'cv-films');
    for (const credit of list(job.films)) {
      const row = element('li');
      row.append(element('span', 'film', credit.title), element('span', 'yr', credit.year), element('em', '', credit.work));
      films.append(row);
    }
    const body = element('div', 'cv-body');
    body.append(element('h4', 'cv-studio', job.studio), element('div', 'cv-role', job.role), films);
    const item = element('li', 'cv-item reveal');
    item.append(dates, body);
    return item;
  }));
  sectionHeading('credits', experience.title, jobs.length, experience.unit, experience.period);
  setText('.cv-subgrid > :first-child h5', experience.educationTitle);
  setText('.cv-subgrid > :last-child h5', experience.toolkitTitle);
  setText('.toolkit', experience.toolkit);
  select('.cv-subgrid ul').replaceChildren(...list(experience.education).map(school => {
    const row = element('li');
    row.append(element('span', 'school', school.school), element('em', '', school.detail));
    return row;
  }));
  observeReveals(select('.cv-list'));
}

function renderSections(data) {
  const container = select('#custom-sections');
  container.replaceChildren();
  list(data.sections).forEach((item, index) => {
    const section = element('section', 'custom-section');
    const anchor = String(item.anchor || '').trim().replace(/^#/, '');
    const base = /^[a-z][\w-]*$/i.test(anchor) ? anchor : 'section-' + (index + 1);
    let id = base;
    for (let suffix = 2; document.getElementById(id); suffix++) id = base + '-' + suffix;
    section.id = id;
    const heading = element('div', 'section-label');
    heading.append(element('span', 'num-box', padded(4 + index)), element('h2', 'title-box', item.title));
    const blocks = element('div', 'custom-blocks');
    for (const block of list(item.blocks)) {
      const figure = element('figure', 'custom-block');
      if (block.type === 'text' && block.text) {
        figure.append(element('p', '', block.text));
      } else if (block.type === 'image' && safeUrl(block.image)) {
        const img = element('img');
        img.loading = 'lazy';
        img.src = safeUrl(block.image).href;
        img.alt = block.alt || '';
        figure.append(img);
      } else if (block.type === 'video') {
        const url = videoPlayer(block.url);
        if (!url) continue;
        setPlayer(figure, url, block.caption || item.title || 'Video');
      } else continue;
      if (block.caption) figure.append(element('figcaption', '', block.caption));
      blocks.append(figure);
    }
    section.append(heading, blocks);
    container.append(section);
  });
  if (location.hash && window.scrollY === 0) {
    const target = document.getElementById(location.hash.slice(1));
    if (target && container.contains(target)) target.scrollIntoView();
  }
}

// A failed data request leaves that section's published HTML available.
async function loadSection(name, render) {
  try {
    const result = await fetch('/data/' + name + '.json', { cache: 'no-cache' });
    if (!result.ok) throw new Error('HTTP ' + result.status);
    const data = await result.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid content file');
    render(data);
  } catch (error) {
    console.warn('Could not load portfolio section:', name, error.message);
  }
}

const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('in');
    const preview = entry.target.querySelector('video[data-preview]');
    if (preview) preview.src = preview.dataset.preview;
    observer.unobserve(entry.target);
  }
}, { threshold: 0, rootMargin: '0px 0px -1px 0px' }) : null;

function observeReveals(root) {
  if (!observer) return;
  root.querySelectorAll('.reveal').forEach(node => {
    node.classList.add('reveal-pending');
    observer.observe(node);
  });
}

const menu = select('#menuOverlay');
const lightbox = select('#lightbox');
let returnFocus;
let activeTile = 0;
let lightboxVideo = null;

function openDialog(dialog, closeButton) {
  returnFocus = document.activeElement;
  document.body.style.overflow = 'hidden';
  dialog.classList.add('open');
  dialog.setAttribute('aria-hidden', 'false');
  closeButton.focus({preventScroll: true});
}

function closeDialog(dialog, restore = true) {
  if (dialog === lightbox) releaseLightboxVideo();
  dialog.classList.remove('open');
  dialog.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  if (restore && returnFocus?.isConnected) returnFocus.focus({preventScroll: true});
}

function releaseLightboxVideo() {
  if (!lightboxVideo) return;
  lightboxVideo.onerror = null;
  lightboxVideo.pause();
  lightboxVideo.removeAttribute('src');
  lightboxVideo.load();
  lightboxVideo.remove();
  lightboxVideo = null;
  lightbox.querySelector('.video-fallback')?.remove();
}

function showTile(index, playVideo = false) {
  const tiles = select('.gallery').children;
  if (!tiles.length) return;
  activeTile = (index + tiles.length) % tiles.length;
  const tile = tiles[activeTile];
  const title = tile.querySelector('.overlay span').textContent;
  const photo = select('#lbImg');
  releaseLightboxVideo();
  photo.hidden = Boolean(tile.dataset.video);
  if (tile.dataset.video) {
    const video = element('video');
    video.controls = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'metadata';
    video.setAttribute('aria-label', title);
    lightboxVideo = video;
    const stage = lightbox.querySelector('.stage');
    video.onerror = () => {
      if (video !== lightboxVideo || stage.querySelector('.video-fallback')) return;
      const link = element('a', 'video-fallback', 'Open original MP4 ↗');
      link.href = tile.href;
      link.target = '_blank';
      link.rel = 'noopener';
      stage.append(link);
    };
    stage.append(video);
    video.src = tile.dataset.video;
    if (playVideo) video.play().catch(() => { /* Native controls remain available. */ });
  } else {
    const img = tile.querySelector('img');
    photo.src = img.src;
    photo.alt = img.alt;
  }
  select('#lbTitle').textContent = title;
  select('#lbCredit').textContent = lightboxCredit;
  select('#lbCounter').replaceChildren(element('span', 'accent', padded(activeTile + 1)), ' / ' + padded(tiles.length));
}

select('#menuBtn').addEventListener('click', () => openDialog(menu, select('#menuClose')));
select('#menuClose').addEventListener('click', () => closeDialog(menu));
menu.querySelector('nav').addEventListener('click', event => {
  if (event.target.closest('a')) closeDialog(menu, false);
});
select('.gallery').addEventListener('click', event => {
  const tile = event.target.closest('a.tile');
  if (!tile || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openDialog(lightbox, select('#lbClose'));
  showTile(Number(tile.dataset.img), true);
});
select('#lbClose').addEventListener('click', () => closeDialog(lightbox));
select('#lbPrev').addEventListener('click', () => showTile(activeTile - 1));
select('#lbNext').addEventListener('click', () => showTile(activeTile + 1));
lightbox.addEventListener('click', event => {
  if (event.target === lightbox || event.target.matches('.stage')) closeDialog(lightbox);
});
document.addEventListener('keydown', event => {
  const dialog = menu.classList.contains('open') ? menu : lightbox.classList.contains('open') ? lightbox : null;
  if (!dialog) return;
  if (event.key === 'Escape') closeDialog(dialog);
  if (event.key === 'Tab') {
    const controls = [...dialog.querySelectorAll('button, a[href], video[controls]')];
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  if (dialog === lightbox && event.target !== lightboxVideo && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    showTile(activeTile + (event.key === 'ArrowLeft' ? -1 : 1));
  }
});

observeReveals(document);
loadSection('site', renderSite);
loadSection('works', renderWorks);
loadSection('experience', renderExperience);
loadSection('sections', renderSections);
