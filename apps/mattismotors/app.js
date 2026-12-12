const view = document.getElementById('view');
let data = null;
let make = 'All';
let query = '';
let scrollBack = 0;
let lastRoute = '';

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

const makes = () => [...new Set(data.cars.map((c) => c.make))];
const carLink = (car) => '#car/' + car.slug;
const link = (url, text) => /^https?:\/\//.test(url || '')
  ? el('a', { href: url, target: '_blank', rel: 'noopener' }, text) : text;

function plate(car) {
  return el('div', { class: 'plate' }, el('span', {}, car.make), el('b', {}, car.model));
}

function card(car) {
  const photo = car.photos[0];
  return el('a', { class: 'card', href: carLink(car) },
    el('div', { class: 'frame' }, photo
      ? el('img', { src: photo.thumb, alt: '', loading: 'lazy' }) : plate(car)),
    el('div', { class: 'make' }, car.make),
    el('div', { class: 'name' }, car.model));
}

function showroom() {
  const grid = el('div', { class: 'grid' });
  const fill = () => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = data.cars.filter((c) => (make === 'All' || c.make === make)
      && words.every((w) => `${c.make} ${c.model} ${c.engine} ${c.drive}`.toLowerCase().includes(w)));
    grid.replaceChildren(...(list.length ? list.map(card) : [el('p', {}, 'No cars match.')]));
  };
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by make' });
  for (const name of ['All', ...makes()]) {
    chips.append(el('button', {
      type: 'button',
      'aria-pressed': String(name === make),
      onclick: (event) => {
        make = name;
        for (const b of chips.children) b.setAttribute('aria-pressed', String(b === event.currentTarget));
        fill();
      },
    }, name));
  }
  const search = el('input', {
    class: 'search', type: 'search', 'aria-label': 'Search cars',
    placeholder: 'Search, for example Skyline or AWD', value: query,
    oninput: (event) => { query = event.target.value; fill(); },
  });
  fill();
  const progress = data.fetch.running
    ? ` · fetching photos ${data.fetch.done}/${data.fetch.total}, reload to see more` : '';
  return el('div', { class: 'wrap' },
    el('h1', {}, data.title),
    el('p', { class: 'sub' }, `${data.cars.length} cars · ${makes().length} makes${progress}`),
    chips, search, grid);
}

function indexView() {
  const columns = el('div', { class: 'columns' });
  for (const name of [...makes()].sort((a, b) => a.localeCompare(b))) {
    const cars = data.cars.filter((c) => c.make === name);
    columns.append(el('section', { class: 'group' },
      el('h2', {}, `${name} ${cars.length}`),
      ...cars.map((c) => el('a', { href: carLink(c) }, c.model))));
  }
  return el('div', { class: 'wrap' },
    el('header', { class: 'index-head' },
      el('h1', {}, 'The Index'),
      el('div', {}, `${data.cars.length} cars, ${makes().length} makes, A to Z.`)),
    columns);
}

function detail(car) {
  const position = data.cars.indexOf(car);
  const previous = data.cars[(position - 1 + data.cars.length) % data.cars.length];
  const next = data.cars[(position + 1) % data.cars.length];
  const hero = el('div', { class: 'hero' });
  const credit = el('p', { class: 'credit' });
  const thumbs = el('div', { class: 'thumbs' });
  const show = (i) => {
    const photo = car.photos[i];
    hero.replaceChildren(el('img', { src: photo.url, alt: `${car.make} ${car.model}, photo ${i + 1}` }));
    credit.replaceChildren();
    if (photo.source) {
      credit.append('Photo: ', photo.author, ' · ', link(photo.license_url, photo.license),
        ' · ', link(photo.source, 'Wikimedia Commons'));
    }
    [...thumbs.children].forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  };
  if (car.photos.length > 1) {
    car.photos.forEach((photo, i) => thumbs.append(el('button', {
      type: 'button', 'aria-label': `Show photo ${i + 1}`, onclick: () => show(i),
    }, el('img', { src: photo.thumb, alt: '', loading: 'lazy' }))));
  }
  if (car.photos.length) show(0); else hero.append(plate(car));

  const stats = el('dl', { class: 'stats' });
  for (const [label, value] of [['Years', car.years], ['Engine', car.engine],
    ['Power', car.power], ['Drivetrain', car.drive]]) {
    if (value) stats.append(el('div', {}, el('dt', {}, label), el('dd', {}, value)));
  }
  return el('div', { class: 'wrap' },
    el('a', { class: 'back', href: lastRoute }, '← Back'),
    el('div', { class: 'make' }, car.make),
    el('h1', {}, car.model),
    hero, thumbs, credit, stats,
    car.note ? el('p', { class: 'note' }, car.note) : null,
    el('p', { class: 'hint' }, 'Use your own photo: save it as ', el('code', {}, `photos/${car.slug}.jpg`)),
    el('div', { class: 'pager' },
      el('a', { href: carLink(previous), id: 'previous' }, `← ${previous.make} ${previous.model}`),
      el('a', { href: carLink(next), id: 'next' }, `${next.make} ${next.model} →`)));
}

function render() {
  const hash = location.hash;
  const car = hash.startsWith('#car/') && data.cars.find((c) => carLink(c) === hash);
  const isIndex = hash === '#index';
  document.body.className = isIndex ? 'light' : '';
  document.getElementById('nav-showroom').toggleAttribute('aria-current', !car && !isIndex);
  document.getElementById('nav-index').toggleAttribute('aria-current', isIndex);
  document.title = car ? `${car.make} ${car.model}` : data.title;
  view.replaceChildren(car ? detail(car) : isIndex ? indexView() : showroom());
  if (!car) lastRoute = isIndex ? '#index' : '#';
}

window.addEventListener('hashchange', (event) => {
  const from = new URL(event.oldURL).hash;
  const fromList = !from.startsWith('#car/');
  if (fromList) scrollBack = window.scrollY;
  render();
  window.scrollTo(0, location.hash.startsWith('#car/') || fromList ? 0 : scrollBack);
});

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const id = { ArrowLeft: 'previous', ArrowRight: 'next' }[event.key];
  if (id && document.getElementById(id)) document.getElementById(id).click();
});

fetch('/api/cars')
  .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
  .then((result) => { data = result; render(); })
  .catch(() => view.replaceChildren(el('p', { class: 'wrap' }, 'Could not load the cars. Check: docker compose logs')));
