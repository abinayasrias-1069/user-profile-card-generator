
// Profile Cards in the browser: a live preview while you type, then the server makes the real card.

const FIELDS = ['name', 'bio', 'skills', 'github', 'linkedin', 'website'];
const COLORS = ['#4f46e5', '#0f766e', '#b45309', '#be185d', '#1d4ed8', '#6d28d9', '#047857', '#9f1239'];
const LABELS = { github: 'GitHub', linkedin: 'LinkedIn', website: 'Website' };

const $ = (id) => document.getElementById(id);
const form = $('card-form');
const makeButton = $('make');
const formError = $('form-error');
const result = $('result');
const resultLink = $('result-link');

function initialsOf(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...words[0]][0];
  const last = words.length > 1 ? [...words[words.length - 1]][0] : '';
  return (first + last).toUpperCase();
}

function colorFor(name) {
  let hash = 0;
  for (const ch of name.replace(/\s+/g, ' ').trim()) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

function skillsFrom(text) {
  const seen = new Set();
  return text.split(',').map((s) => s.trim()).filter((s) => {
    const key = s.toLowerCase();
    if (!s || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function updatePreview() {
  const name = $('name').value.trim();
  $('preview').style.setProperty('--card-color', colorFor(name || '?'));
  $('pv-avatar').textContent = initialsOf(name);
  $('pv-name').textContent = name || 'Your name';
  $('pv-bio').textContent = $('bio').value.trim() || 'A line or two about you.';
  $('pv-skills').replaceChildren(...skillsFrom($('skills').value).slice(0, 8).map((skill) => {
    const li = document.createElement('li');
    li.textContent = skill;
    return li;
  }));
  $('pv-links').replaceChildren(...Object.keys(LABELS).filter((key) => $(key).value.trim()).map((key) => {
    const span = document.createElement('span');
    span.className = 'card-link';
    span.textContent = LABELS[key];
    return span;
  }));
  $('bio-count').textContent = `${$('bio').value.length} / 280`;
}

form.addEventListener('input', updatePreview);

function clearErrors() {
  for (const key of FIELDS) {
    $(key).removeAttribute('aria-invalid');
    $(`err-${key}`).textContent = '';
  }
  formError.hidden = true;
}

function showErrors(fields, message) {
  for (const [key, text] of Object.entries(fields || {})) {
    if (!FIELDS.includes(key)) continue;
    $(key).setAttribute('aria-invalid', 'true');
    $(`err-${key}`).textContent = text;
  }
  formError.textContent = message;
  formError.hidden = !message;
  const first = FIELDS.find((key) => fields && fields[key]);
  if (first) $(first).focus();
}

async function loadRecent() {
  try {
    const res = await fetch('/api/profiles');
    if (!res.ok) throw new Error(String(res.status));
    const list = await res.json();
    $('recent').replaceChildren(...list.map((p) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = p.url;
      const dot = document.createElement('span');
      dot.className = 'avatar-sm';
      dot.style.setProperty('--card-color', p.color);
      dot.textContent = p.initials;
      const text = document.createElement('span');
      text.textContent = p.name;
      a.append(dot, text);
      li.append(a);
      return li;
    }));
    $('recent-empty').hidden = list.length > 0;
  } catch {
    $('recent-empty').textContent = 'Could not load recent cards.';
    $('recent-empty').hidden = false;
  }
}

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(resultLink.href);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Copy failed: open the card and copy its address';
  }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2500);
});

// Make the card
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearErrors();

  const body = {
    name: $('name').value,
    bio: $('bio').value,
    skills: $('skills').value,
    links: {
      github: $('github').value,
      linkedin: $('linkedin').value,
      website: $('website').value
    }
  };

  makeButton.disabled = true;
  makeButton.textContent = 'Creating...';

  try {
    const res = await fetch('/api/profiles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    const data = await res.json();

    if (res.status === 400) {
      showErrors(data.fields, data.error);
      return;
    }

    if (!res.ok) {
      throw new Error('Something went wrong. Please try again.');
    }

    resultLink.href = data.url;
    result.hidden = false;
    await loadRecent();

  } catch (error) {
    formError.textContent = error.message || 'Unable to create your profile. Please try again.';
    formError.hidden = false;
  } finally {
    makeButton.disabled = false;
    makeButton.textContent = 'Create my card';
  }
});

updatePreview();
loadRecent();
