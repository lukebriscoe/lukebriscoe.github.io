// Coffee log: lukebriscoe.com/coffee
// Coffees live in Firestore and anyone can read them. Only the owner (an account
// listed in /admins in Firestore) sees the "Add new coffee" button and can rate.
// A new coffee starts with a photo of the label: Gemini, through Firebase AI Logic
// (free tier, no billing), reads it and fills in the form for checking.

const SDK = "https://www.gstatic.com/firebasejs/13.5.0";
const MODEL = "gemini-3.5-flash-lite";
const THUMB_SIDE = 240;        // stored photo: shown at 84px (168px on retina), so 240px is plenty
const MAX_PHOTO = 28000;       // characters; the Firestore rules allow 30,000
const DEFAULT_ROASTER = "Rave Coffee"; // where the monthly bags come from; a label naming another roaster wins
const RECAPTCHA_SITE_KEY = "6LfzNEcuAAAAADbULnyle1zUNO6r2_M41ZdRR_Vv"; // Fraud Defense (reCAPTCHA) site key: public by design

// The Firebase web config is public by design: Firestore rules decide who can write.
const PROD_CONFIG = {
  apiKey: "AIzaSyCa0Qg-mulMc1ulAUi24ec_KgpUG6u-4HI",
  authDomain: "coffee-log-lb.firebaseapp.com",
  projectId: "coffee-log-lb",
  appId: "1:806195667300:web:4c8a0b2edff7c114079a71",
};

// Locally the page uses the emulators; add ?live to the URL to try it against the real project.
const params = new URLSearchParams(location.search);
const LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname) && !params.has("live");
// The sign-in link is hidden from visitors: open the page with ?owner to see it.
const SHOW_SIGNIN = params.has("owner");
const config = LOCAL ? { apiKey: "demo-key", projectId: "demo-coffee", authDomain: "demo-coffee.firebaseapp.com" } : PROD_CONFIG;

const { initializeApp } = await import(`${SDK}/firebase-app.js`);
const { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } = await import(`${SDK}/firebase-auth.js`);
const { getFirestore, connectFirestoreEmulator, collection, query, orderBy, onSnapshot, doc, getDoc,
        updateDoc, deleteDoc, writeBatch, serverTimestamp } = await import(`${SDK}/firebase-firestore.js`);

const app = initializeApp(config);

const auth = getAuth(app);
const db = getFirestore(app);
if (LOCAL) {
  connectAuthEmulator(auth, "http://127.0.0.1:9299", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8288);
}

const FIELDS = ["roaster", "country", "name", "region", "producer", "process", "variety", "altitude", "roast", "tastingNotes", "notes", "received"];
const root = document.querySelector("[data-coffee]");
const $ = (s, el = document) => el.querySelector(s);
const els = {
  list: $("[data-list]", root), stats: $("[data-stats]", root), count: $("[data-count]", root),
  q: $("[data-q]", root), filters: $("[data-filters]", root), owner: $("[data-owner]", root),
  add: $("[data-add]", root), addManual: $("[data-add-manual]", root),
  file: $("[data-file]", root), auth: $("[data-auth]", root), signin: $("[data-signin]", root), who: $("[data-who]", root),
  dialog: $("[data-dialog]"), form: $("[data-form]"), dtitle: $("[data-dtitle]"), reading: $("[data-reading]"),
  readingText: $("[data-reading-text]"), preview: $("[data-preview]"), formCups: $("[data-form-cups]"),
  formBeans: $("[data-form-beans]"), before: $("[data-before]"),
  err: $("[data-err]"), del: $("[data-delete]"), save: $("[data-save]"),
};

let coffees = [];
let isOwner = false;
let filter = "all";
let editing = null;   // { id, photo, rating } of the coffee in the dialog

// ---------- Helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const monthName = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};
const thisMonth = () => new Date().toISOString().slice(0, 7);
const title = (c) => c.name || (c.country ? `${c.country}` : "Unnamed coffee");
// Photos are JPEG data URLs; anything else is never put into the page.
const safePhoto = (p) => (typeof p === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p) ? p : null);
// A coffee bean, drawn (there's no bean emoji): filled for the roast level, faded like an unlit cup otherwise.
const BEAN = `<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(30 12 12)"><ellipse cx="12" cy="12" rx="6.5" ry="9.5" fill="currentColor"/><path d="M12 4c-2.4 2.7-2.4 5.3 0 8s2.4 5.3 0 8" fill="none" stroke="rgba(0,0,0,.38)" stroke-width="1.6" stroke-linecap="round"/></g></svg>`;
const bean = (on) => `<span class="bean${on ? " on" : ""}">${BEAN}</span>`;

// The roast as the label shows it: the word, then its 5-bean scale filled to the level.
function roastHtml(c) {
  const level = Number.isInteger(c.roastLevel) && c.roastLevel >= 1 && c.roastLevel <= 5 ? c.roastLevel : null;
  if (!c.roast && !level) return "";
  const word = c.roast ? `${esc(c.roast)}${/roast/i.test(c.roast) ? "" : " roast"}` : "Roast";
  const beans = level ? ` <span class="beans" role="img" aria-label="Roast ${level} of 5">${[1, 2, 3, 4, 5].map((i) => bean(i <= level)).join("")}</span>` : "";
  return `<span class="cf-roast">${word}${beans}</span>`;
}
const bucket = (r) => (!r ? "unrated" : r >= 4 ? "loved" : r === 3 ? "fine" : "no");

function cups(rating, { interactive = false, id = "" } = {}) {
  let html = "";
  for (let i = 1; i <= 5; i++) {
    const on = rating && i <= rating ? " on" : "";
    html += interactive
      ? `<button type="button" class="cup${on}" data-rate="${i}" data-id="${id}" aria-label="${i} cup${i > 1 ? "s" : ""}">☕</button>`
      : `<span class="cup${on}" aria-hidden="true">☕</span>`;
  }
  const label = rating ? `${rating} out of 5 cups` : "Not rated yet";
  return `<span class="cups" role="${interactive ? "group" : "img"}" aria-label="${label}">${html}</span>`;
}

// ---------- Render ----------
function matches(c, q) {
  if (filter !== "all" && bucket(c.rating) !== filter) return false;
  if (!q) return true;
  return [c.name, c.country, c.roaster, c.process, c.roast, c.region, c.producer, c.variety, c.tastingNotes, c.notes]
    .some((v) => v && v.toLowerCase().includes(q));
}

function row(c) {
  const photo = safePhoto(c.photo);
  const meta = [...[c.roaster, c.process].filter(Boolean).map(esc), roastHtml(c), ...[c.region, c.variety].filter(Boolean).map(esc)]
    .filter(Boolean).join(" · ");
  const extra = [c.producer && `Producer: ${esc(c.producer)}`, c.altitude && esc(c.altitude)].filter(Boolean).join(" · ");
  return `<li class="cf-row${photo ? " has-photo" : ""}">
    ${photo ? `<img class="cf-thumb" src="${esc(photo)}" alt="Label of ${esc(title(c))}" loading="lazy">` : ""}
    <div class="cf-main">
      ${c.country && c.name ? `<div class="cf-origin">${esc(c.country)}</div>` : ""}
      <h3>${esc(title(c))}</h3>
      ${meta ? `<div class="cf-meta">${meta}</div>` : ""}
      ${extra ? `<div class="cf-meta">${extra}</div>` : ""}
      ${c.tastingNotes ? `<div class="cf-notes"><span>Tastes of</span> ${esc(c.tastingNotes)}</div>` : ""}
      ${c.notes ? `<div class="cf-mine">“${esc(c.notes)}”</div>` : ""}
    </div>
    <div class="cf-side">
      ${cups(c.rating, { interactive: isOwner, id: c.id })}
      ${isOwner ? `<button type="button" class="cf-edit" data-edit="${c.id}">Edit</button>` : ""}
    </div>
  </li>`;
}

function render() {
  const q = els.q.value.trim().toLowerCase();
  const shown = coffees.filter((c) => matches(c, q));
  const unrated = coffees.filter((c) => !c.rating).length;
  $('[data-f="unrated"]', els.filters).hidden = !unrated;
  if (filter === "unrated" && !unrated) setFilter("all", false);

  els.count.textContent = q || filter !== "all" ? `${shown.length} of ${coffees.length} coffees` : "";

  if (!coffees.length) {
    els.list.innerHTML = `<p class="empty">No coffees yet.</p>`;
    return;
  }
  if (!shown.length) {
    els.list.innerHTML = `<p class="empty">Nothing matches that.</p>`;
    return;
  }

  // Group by month received; the coffees from the old Apple Note have no date.
  const groups = new Map();
  for (const c of shown) {
    const k = c.received || "earlier";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c);
  }
  const keys = [...groups.keys()].sort((a, b) => (a === "earlier" ? 1 : b === "earlier" ? -1 : b.localeCompare(a)));
  els.list.innerHTML = keys.map((k) => `<section class="cf-group">
      <h2>${k === "earlier" ? "Before December 2026<small>From my old notes</small>" : esc(monthName(k))}</h2>
      <ol>${groups.get(k).map(row).join("")}</ol>
    </section>`).join("");
}

function renderStats() {
  const rated = coffees.filter((c) => c.rating);
  if (!coffees.length) { els.stats.innerHTML = ""; return; }
  const dist = [1, 2, 3, 4, 5].map((n) => rated.filter((c) => c.rating === n).length);
  const max = Math.max(...dist, 1);
  const fav = coffees.find((c) => c.favourite);

  const byCountry = new Map();
  for (const c of rated) {
    if (!c.country) continue;
    const e = byCountry.get(c.country) || { n: 0, sum: 0 };
    e.n++; e.sum += c.rating;
    byCountry.set(c.country, e);
  }
  const ranked = [...byCountry].filter(([, e]) => e.n >= 3).sort((a, b) => b[1].sum / b[1].n - a[1].sum / a[1].n || b[1].n - a[1].n);
  const best = ranked[0];
  const most = [...byCountry].sort((a, b) => b[1].n - a[1].n)[0];

  els.stats.innerHTML = `
    <div class="cf-stat"><b>${coffees.length}</b><span>coffees tried</span></div>
    ${fav ? `<div class="cf-stat fav"><b>${esc(title(fav))}</b><span>all-time favourite${fav.country && fav.name ? ` · ${esc(fav.country)}` : ""}</span></div>` : ""}
    ${best ? `<div class="cf-stat"><b>${esc(best[0])}</b><span>best origin · ${(best[1].sum / best[1].n).toFixed(1)}☕</span></div>` : ""}
    ${most ? `<div class="cf-stat"><b>${esc(most[0])}</b><span>most tried · ${most[1].n}</span></div>` : ""}
    <div class="cf-dist" role="img" aria-label="Ratings: ${dist.map((n, i) => `${n} at ${i + 1} cup${i ? "s" : ""}`).join(", ")}">
      ${dist.map((n, i) => `<div class="bar"><i style="--h:${(n / max) * 100}%"></i><em>${n}</em><span>${i + 1}☕</span></div>`).join("")}
    </div>`;
}

function setFilter(f, rerender = true) {
  filter = f;
  for (const b of els.filters.querySelectorAll("[data-f]")) b.setAttribute("aria-pressed", String(b.dataset.f === f));
  if (rerender) render();
}

// ---------- Data ----------
onSnapshot(query(collection(db, "coffees"), orderBy("seq", "desc")), (snap) => {
  coffees = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderStats();
  render();
  if (els.dialog.open && !els.save.disabled) showBefore();
}, (err) => {
  console.error(err);
  els.list.innerHTML = `<p class="empty">Couldn't load the coffees. Try again in a minute.</p>`;
});

// ---------- Auth ----------
onAuthStateChanged(auth, async (user) => {
  isOwner = false;
  if (user) {
    try { isOwner = (await getDoc(doc(db, "admins", user.uid))).exists(); } catch (e) { console.error(e); }
    if (!isOwner) console.info(`Signed in, but not an owner. To allow writes, add a document at admins/${user.uid} in Firestore.`);
  }
  els.auth.hidden = !(SHOW_SIGNIN || user); // once signed in, keep "Sign out" reachable
  els.signin.textContent = user ? "Sign out" : "Sign in";
  els.who.textContent = user ? ` · ${user.displayName || user.email}${isOwner ? "" : ` (read only, uid ${user.uid})`}` : "";
  els.owner.hidden = !isOwner;
  render();
});

els.signin.addEventListener("click", async () => {
  if (auth.currentUser) return signOut(auth);
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { if (e.code !== "auth/popup-closed-by-user") alert(`Sign-in failed: ${e.message}`); }
});

// ---------- Filters ----------
els.q.addEventListener("input", render);
els.filters.addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) setFilter(b.dataset.f); });

// ---------- Rating straight from the list ----------
els.list.addEventListener("click", async (e) => {
  const cup = e.target.closest("[data-rate]");
  if (cup && isOwner) {
    const c = coffees.find((x) => x.id === cup.dataset.id);
    const n = Number(cup.dataset.rate);
    await updateDoc(doc(db, "coffees", c.id), { rating: c.rating === n ? null : n, updatedAt: serverTimestamp() });
    return;
  }
  const edit = e.target.closest("[data-edit]");
  if (edit) openDialog(coffees.find((x) => x.id === edit.dataset.edit));
});

// ---------- Add / edit dialog ----------
let formRating = null;
function drawFormCups() {
  els.formCups.innerHTML = [1, 2, 3, 4, 5].map((i) =>
    `<button type="button" class="cup${formRating && i <= formRating ? " on" : ""}" data-n="${i}" aria-label="${i} cup${i > 1 ? "s" : ""}" aria-pressed="${formRating === i}">☕</button>`).join("")
    + `<span class="cf-rlabel">${formRating ? `${formRating} of 5` : "Not tried yet"}</span>`;
}
// The roast level in the dialog: 5 beans to tap, like the rating cups. Tapping the lit level again clears it.
function drawFormBeans() {
  const level = Number(els.form.elements.roastLevel.value) || null;
  els.formBeans.innerHTML = [1, 2, 3, 4, 5].map((i) =>
    `<button type="button" class="bean${level && i <= level ? " on" : ""}" data-n="${i}" aria-label="Roast ${i} of 5" aria-pressed="${level === i}">${BEAN}</button>`).join("");
}
els.formBeans.addEventListener("click", (e) => {
  const b = e.target.closest("[data-n]");
  if (!b) return;
  const input = els.form.elements.roastLevel;
  input.value = input.value === b.dataset.n ? "" : b.dataset.n;
  drawFormBeans();
});
els.formCups.addEventListener("click", (e) => {
  const b = e.target.closest("[data-n]");
  if (!b) return;
  const n = Number(b.dataset.n);
  formRating = formRating === n ? null : n;
  drawFormCups();
});

// ---------- Had this before? ----------
// Names come from labels and from hand-typed notes, so compare words: ignore accents, case, process words
// and words like "farm", and allow one wrong letter in longer words.
const FILLER = new Set(("coffee farm finca estate coop co op cooperative blend lot natural washed honey anaerobic anoxic process "
  + "the de del la el los las and y of").split(" "));
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function nameWords(name) {
  const all = plain(name).match(/[a-z0-9]+/g) || [];
  const main = all.filter((w) => !FILLER.has(w));
  return [...new Set(main.length ? main : all)];
}
function sameWord(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}
const within = (a, b) => a.every((w) => b.some((x) => sameWord(w, x)));

// "same", "similar" (one name contains the other, only the lot number differs, or the country differs), or null.
function compareCoffee(a, b) {
  const x = nameWords(a.name), y = nameWords(b.name);
  if (!x.length || !y.length) return null;
  const sameCountry = !a.country || !b.country || plain(a.country).trim() === plain(b.country).trim();
  if (within(x, y) && within(y, x)) return sameCountry ? "same" : "similar";
  if (!sameCountry) return null;
  const noNumbers = (words) => words.filter((w) => !/^\d+$/.test(w));
  const p = noNumbers(x), q = noNumbers(y);
  const [short, long] = p.length <= q.length ? [p, q] : [q, p];
  return short.some((w) => w.length >= 4) && within(short, long) ? "similar" : null;
}

// Only a note in the dialog: the coffee can still be saved as a new entry.
function showBefore() {
  const now = { name: els.form.elements.name.value, country: els.form.elements.country.value };
  const earlier = coffees.filter((c) => c.id !== editing.id && (!editing.id || c.seq < editing.seq));
  const found = earlier.map((c) => ({ c, how: compareCoffee(now, c) })).filter((m) => m.how);
  const same = found.filter((m) => m.how === "same");
  const shown = same.length ? same : found;
  els.before.hidden = !shown.length;
  if (!editing.id) updateRepeatNote(same);
  const times = same.length === 1 ? "" : same.length === 2 ? " twice" : ` ${same.length} times`;
  const heading = same.length ? `You've had this before${times && `, logged${times}`}` : "You may have had this before";
  els.before.innerHTML = shown.length ? `<b>${heading}</b><ul>${shown.map(({ c }) => {
    const details = [c.roaster, c.process, c.received ? monthName(c.received) : "before December 2026", c.notes && `“${c.notes}”`];
    return `<li>${[[c.country, c.name].filter(Boolean).join(" "), c.rating ? `${c.rating}☕` : "not rated", ...details].filter(Boolean).map(esc).join(" · ")}</li>`;
  }).join("")}</ul>` : "";
}

// A new coffee that's a repeat gets a line in "My notes" saying when it was had before. It follows the name
// as that changes, keeps anything typed around it, and stays away once edited or deleted by hand.
let autoNote = "";
function repeatNote(same) {
  if (!same.length) return "";
  const months = new Map();
  for (const { c } of same) months.set(c.received || "", (months.get(c.received || "") || 0) + 1);
  const parts = [...months].sort(([a], [b]) => b.localeCompare(a)).map(([ym, n]) =>
    `${n === 1 ? "" : n === 2 ? "twice " : `${n} times `}${ym ? `in ${monthName(ym)}` : "before December 2026"}`);
  return `Also had this coffee ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}`;
}
function updateRepeatNote(same) {
  const box = els.form.elements.notes;
  if (autoNote && !box.value.includes(autoNote)) return;
  const rest = autoNote ? box.value.replace(autoNote, "") : box.value;
  const lead = autoNote ? autoNote.match(/^[.\s]*/)[0] : !rest.trim() ? "" : /[.!?]\s*$/.test(rest) ? " " : ". ";
  const text = repeatNote(same);
  const note = text && lead + text;
  const next = autoNote ? box.value.replace(autoNote, note) : rest + note;
  if (next.length > box.maxLength) return;
  box.value = next;
  autoNote = note;
}

for (const f of ["name", "country"]) els.form.elements[f].addEventListener("input", showBefore);

function openDialog(c = null, { photo = null } = {}) {
  editing = { id: c?.id || null, photo: c?.photo || photo, seq: c?.seq };
  els.form.reset();
  autoNote = "";
  for (const f of FIELDS) els.form.elements[f].value = c?.[f] || "";
  if (!c) { els.form.elements.received.value = thisMonth(); els.form.elements.roaster.value = DEFAULT_ROASTER; }
  els.form.elements.roastLevel.value = c?.roastLevel || "";
  els.form.elements.favourite.checked = !!c?.favourite;
  formRating = c?.rating || null;
  drawFormCups();
  drawFormBeans();
  els.dtitle.textContent = c ? "Edit coffee" : "New coffee";
  els.del.hidden = !c;
  els.err.hidden = true;
  els.reading.hidden = true;
  const preview = safePhoto(editing.photo);
  els.preview.hidden = !preview;
  if (preview) els.preview.src = preview;
  showBefore();
  els.dialog.showModal();
}

els.add.addEventListener("click", () => els.file.click());
els.addManual.addEventListener("click", () => openDialog());

els.file.addEventListener("change", async () => {
  const file = els.file.files[0];
  els.file.value = "";
  if (!file) return;
  let forAI, thumb;
  try {
    [forAI, thumb] = await Promise.all([shrink(file, 1600, 0.85), thumbnail(file)]);
  } catch (e) {
    console.error(e);
    alert("Couldn't open that photo. Try another one, or add the coffee without a photo.");
    return;
  }
  openDialog(null, { photo: thumb });
  els.reading.hidden = false;
  els.readingText.textContent = "Reading the label…";
  els.save.disabled = true;
  try {
    const found = await readLabel(forAI);
    for (const f of FIELDS) if (found[f] && !els.form.elements[f].value) els.form.elements[f].value = found[f];
    if (found.roastLevel >= 1 && found.roastLevel <= 5 && !els.form.elements.roastLevel.value) { els.form.elements.roastLevel.value = String(found.roastLevel); drawFormBeans(); }
    if (found.roaster && !/rave/i.test(found.roaster)) els.form.elements.roaster.value = found.roaster;
    showBefore();
    els.reading.hidden = true;
  } catch (e) {
    console.error(e);
    els.readingText.textContent = "Couldn't read the label, so fill it in by hand.";
    els.reading.classList.add("failed");
  } finally {
    els.save.disabled = false;
  }
});

els.form.addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "save") return; // cancel / close
  e.preventDefault();
  const data = {};
  for (const f of FIELDS) {
    const v = els.form.elements[f].value.trim();
    data[f] = v || null;
  }
  if (!data.name && !data.country) {
    els.err.textContent = "Add at least a country or a name.";
    els.err.hidden = false;
    return;
  }
  data.roastLevel = Number(els.form.elements.roastLevel.value) || null;
  data.rating = formRating;
  data.favourite = els.form.elements.favourite.checked;
  data.photo = editing.photo || null;
  data.updatedAt = serverTimestamp();
  els.save.disabled = true;
  try {
    // Only one all-time favourite: picking a new one clears the old one in the same write.
    const batch = writeBatch(db);
    const ref = editing.id ? doc(db, "coffees", editing.id) : doc(collection(db, "coffees"));
    if (editing.id) batch.update(ref, data);
    else batch.set(ref, { ...data, seq: Date.now(), source: "label", createdAt: serverTimestamp() });
    if (data.favourite) {
      for (const c of coffees) if (c.favourite && c.id !== ref.id) batch.update(doc(db, "coffees", c.id), { favourite: false, updatedAt: serverTimestamp() });
    }
    await batch.commit();
    els.dialog.close();
  } catch (err) {
    console.error(err);
    els.err.textContent = `Couldn't save: ${err.message}`;
    els.err.hidden = false;
  } finally {
    els.save.disabled = false;
  }
});

els.del.addEventListener("click", async () => {
  if (!editing.id || !confirm("Delete this coffee?")) return;
  await deleteDoc(doc(db, "coffees", editing.id));
  els.dialog.close();
});

// The small photo that is stored: 240px, lowering the quality if needed to stay under the size limit.
async function thumbnail(file) {
  for (const q of [0.75, 0.6, 0.45, 0.3]) {
    const out = await shrink(file, THUMB_SIDE, q);
    if (out.length <= MAX_PHOTO) return out;
  }
  throw new Error("Photo is too large even when shrunk");
}

// Resize a photo in the browser; returns a JPEG data URL.
async function shrink(file, maxSide, quality) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- Reading the label with Gemini ----------
const PROMPT = `Read this photo of the label on a bag of speciality coffee beans.
Fill in every field the label states, copying its wording but in title case (not all capitals).
- roaster: the company that roasted it.
- country: the country of origin only, e.g. "Ethiopia". Empty for a blend of several countries.
- name: the coffee's own name, usually the farm, washing station, co-op or lot, without the country.
- region, producer, process (e.g. "Washed", "Natural", "Honey", "Anaerobic Natural"), variety, altitude (e.g. "1,900 masl").
- roast: the roast word the label prints, e.g. "Light", "Medium", "Dark" (Rave labels show it under "Roasted:").
- roastLevel: the label's roast scale, usually 5 bean icons: how many are filled in (1 to 5). Leave it out if there's no scale.
- tastingNotes: the flavour notes as one comma-separated string, e.g. "Plum, milk chocolate, black tea".
Use an empty string only for a field the label doesn't mention.`;

async function readLabel(dataUrl) {
  if (LOCAL) {
    // There's no emulator for Gemini: pretend, so the flow can be tried locally.
    await new Promise((r) => setTimeout(r, 1200));
    return { roaster: "Rave Coffee", country: "Ethiopia", name: "Test Label (local mock)", region: "Guji", process: "Natural", variety: "Heirloom", altitude: "2,100 masl", roast: "Medium", roastLevel: 3, tastingNotes: "Blueberry, jasmine, dark chocolate" };
  }
  await startAppCheck();
  const { getAI, getGenerativeModel, GoogleAIBackend, Schema } = await import(`${SDK}/firebase-ai.js`);
  const keys = ["roaster", "country", "name", "region", "producer", "process", "variety", "altitude", "roast", "tastingNotes"];
  const schema = Schema.object({
    properties: { ...Object.fromEntries(keys.map((k) => [k, Schema.string()])), roastLevel: Schema.integer() },
    optionalProperties: [...keys, "roastLevel"],
  });
  const model = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), {
    model: MODEL,
    generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0 },
  });
  const request = [PROMPT, { inlineData: { mimeType: "image/jpeg", data: dataUrl.split(",")[1] } }];
  // The free tier is sometimes briefly "overloaded" (429/503): wait and try again a few times.
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await model.generateContent(request);
      return JSON.parse(result.response.text());
    } catch (e) {
      const busy = /\[(429|500|503)\b/.test(e.message || "");
      if (!busy || attempt === 4) throw e;
      els.readingText.textContent = `Gemini is busy, trying again (${attempt} of 3)…`;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

// App Check: Firebase only lets this page, on lukebriscoe.com, use Gemini. It is started only when
// a label is read, never for visitors, so it stays well inside the free 10,000 checks a month.
// Testing the live project from 127.0.0.1 uses a debug token instead (registered in the Firebase console).
let appCheckStarted = false;
async function startAppCheck() {
  if (appCheckStarted) return;
  const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(`${SDK}/firebase-app-check.js`);
  if (["127.0.0.1", "localhost"].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN ??= true;
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: false });
  appCheckStarted = true;
}
