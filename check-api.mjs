// check-api.mjs: tests your API from the outside, the way a browser or a reviewer would.
//
//   node check-api.mjs                                   checks http://localhost:3000
//   node check-api.mjs https://your-app.onrender.com      checks your live app
//
// It needs Node.js 20 or newer and no packages. Each line says PASS or FAIL, and a FAIL says what
// came back instead. It sends real requests, so it adds test data (and removes it where your API
// lets it). You do not need to change this file.

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');
const results = [];

async function check(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log(`  PASS  ${name}`);
  } catch (err) {
    results.push(false);
    console.log(`  FAIL  ${name}`);
    console.log(`        ${err.message}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function needs(value, what) {
  if (value === undefined || value === null) throw new Error(`skipped: ${what} did not work, so this cannot be tested yet`);
  return value;
}

// Send one request. body: an object (sent as JSON), a string (sent as it is) or undefined.
async function call(method, path, body, headers = {}) {
  const options = { method, headers: { ...headers }, redirect: 'manual', signal: AbortSignal.timeout(20000) };
  if (body !== undefined) {
    options.headers['Content-Type'] = options.headers['Content-Type'] || 'application/json';
    options.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(BASE + path, options);
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, json, text, headers: res.headers };
}

function said(r) {
  const body = r.text.length > 160 ? `${r.text.slice(0, 160)}...` : r.text;
  return `answered ${r.status}${body ? `: ${body}` : ''}`;
}

async function reachable() {
  try {
    await fetch(`${BASE}/`, { signal: AbortSignal.timeout(90000) });
    return true;
  } catch {
    console.log(`Could not reach ${BASE}`);
    console.log('Start your server first (npm run dev in the starter folder), then run this again.');
    console.log('For a live app, check the address. A sleeping free server can take a minute to wake up.');
    return false;
  }
}

// ---------------------------------------------------------------- the checks for this task
const GOOD = {
  name: '  Checker   Ananya Rao  ',
  bio: 'Final-year student who likes turning messy data into clear dashboards.',
  skills: 'Python, sql , Excel, python, ,SQL',
  links: { github: 'https://github.com/checker-example', linkedin: 'https://www.linkedin.com/in/checker-example', website: '' },
};

function withField(changes) {
  return { ...GOOD, ...changes, links: { ...GOOD.links, ...(changes.links || {}) } };
}

async function refusedFor(body, field) {
  const r = await call('POST', '/api/profiles', body);
  expect(r.status === 400, `${said(r)} (expected 400)`);
  expect(r.json && r.json.fields && typeof r.json.fields[field] === 'string',
    `the answer should include fields.${field} with a message, got ${r.text.slice(0, 160)}`);
}

async function run() {
  let card;
  let unsafe;

  await check('The home page loads', async () => {
    const r = await call('GET', '/');
    expect(r.status === 200, `GET / ${said(r)}`);
    expect(/<form/i.test(r.text), 'the home page has no form');
  });

  await check('GET /api/profiles answers 200 with a JSON list', async () => {
    const r = await call('GET', '/api/profiles');
    expect(r.status === 200, `GET /api/profiles ${said(r)}`);
    expect(Array.isArray(r.json), 'the answer is not a JSON array');
  });

  await check('POST /api/profiles saves a card and answers 201', async () => {
    const r = await call('POST', '/api/profiles', GOOD);
    expect(r.status === 201, `POST /api/profiles ${said(r)}`);
    expect(r.json && typeof r.json.slug === 'string' && r.json.slug, 'the answer has no slug');
    expect(typeof r.json.url === 'string' && r.json.url.includes(r.json.slug), 'the answer has no url with the slug');
    card = r.json;
  });

  await check('The name is tidied and the initials are worked out', async () => {
    needs(card, 'saving a card');
    expect(card.name === 'Checker Ananya Rao', `name should be "Checker Ananya Rao", got ${JSON.stringify(card.name)}`);
    expect(card.initials === 'CR', `initials should be "CR", got ${JSON.stringify(card.initials)}`);
  });

  await check('Skills are split, trimmed and kept once each', async () => {
    needs(card, 'saving a card');
    const want = ['Python', 'sql', 'Excel'];
    expect(JSON.stringify(card.skills) === JSON.stringify(want),
      `"Python, sql , Excel, python, ,SQL" should become ${JSON.stringify(want)}, got ${JSON.stringify(card.skills)}`);
  });

  await check('A missing name is refused with 400 and fields.name', async () => {
    await refusedFor(withField({ name: '   ' }), 'name');
  });

  await check('A bio over 280 characters is refused (fields.bio)', async () => {
    await refusedFor(withField({ bio: 'b'.repeat(281) }), 'bio');
  });

  await check('More than 8 skills are refused (fields.skills)', async () => {
    await refusedFor(withField({ skills: 'a1, a2, a3, a4, a5, a6, a7, a8, a9' }), 'skills');
  });

  await check('A javascript: link is refused (fields.website)', async () => {
    await refusedFor(withField({ links: { website: 'javascript:alert(1)' } }), 'website');
  });

  await check('A GitHub link to another site is refused (fields.github)', async () => {
    await refusedFor(withField({ links: { github: 'https://gitlab.com/someone' } }), 'github');
  });

  await check('The card page /p/<slug> shows the name, skills and links', async () => {
    needs(card, 'saving a card');
    const r = await call('GET', card.url);
    expect(r.status === 200, `GET ${card.url} ${said(r)}`);
    expect(r.text.includes('Checker Ananya Rao'), 'the page does not show the name');
    expect(['Python', 'sql', 'Excel'].every((s) => r.text.includes(s)), 'the page does not show every skill');
    expect(r.text.includes('https://github.com/checker-example'), 'the page does not link to the GitHub address');
  });

  await check('HTML typed into a name shows as text on the card page', async () => {
    const r = await call('POST', '/api/profiles', withField({ name: 'Checker <img src=x onerror=alert(1)>' }));
    expect(r.status === 201, `saving a name with HTML in it ${said(r)}`);
    unsafe = r.json;
    const page = await call('GET', unsafe.url);
    expect(page.status === 200, `GET ${unsafe.url} ${said(page)}`);
    expect(!page.text.includes('<img src=x'), 'the page contains a real <img> tag: escape the name with escapeHtml()');
    expect(page.text.includes('&lt;img'), 'the name should appear escaped, as &lt;img ...');
  });

  await check('An unknown card address answers 404', async () => {
    const r = await call('GET', '/p/no-such-person-0000');
    expect(r.status === 404, `GET /p/no-such-person-0000 ${said(r)}`);
  });

  await check('The new card is first in GET /api/profiles', async () => {
    needs(unsafe, 'saving a card');
    const r = await call('GET', '/api/profiles');
    expect(Array.isArray(r.json) && r.json.length > 0, 'the list is empty');
    expect(r.json[0].slug === unsafe.slug, 'the newest card is not first');
  });

  await check('An unknown API address answers 404 with JSON', async () => {
    const r = await call('GET', '/api/this-does-not-exist');
    expect(r.status === 404, `GET /api/this-does-not-exist ${said(r)}`);
    expect(r.json !== undefined, 'the 404 answer is not JSON');
  });
}

// ---------------------------------------------------------------- run them
if (await reachable()) {
  console.log(`Checking ${BASE}\n`);
  await run();
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed} of ${results.length} checks passed.`);
  if (passed === results.length) {
    console.log('Your API does everything the checker tests. Now work through the test plan in the guide.');
  }
  process.exitCode = passed === results.length ? 0 : 1;
} else {
  process.exitCode = 2;
}
