// Coffee log: lukebriscoe.com/coffee
// Coffees live in Firestore and anyone can read them. Only the owner (an account
// listed in /admins in Firestore) sees the "Add new coffee" button and can rate.
// A new coffee starts with a photo of the label: Gemini, through Firebase AI Logic
// (free tier, no billing), reads it and fills in the form for checking.

const SDK = "https://www.gstatic.com/firebasejs/13.5.0";
const MODEL = "gemini-3.5-flash-lite";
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
        addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } = await import(`${SDK}/firebase-firestore.js`);

const app = initializeApp(config);

const auth = getAuth(app);
const db = getFirestore(app);
if (LOCAL) {
  connectAuthEmulator(auth, "http://127.0.0.1:9299", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8288);
}

const FIELDS = ["roaster", "country", "name", "region", "producer", "process", "variety", "altitude", "tastingNotes", "notes", "received"];
const root = document.querySelector("[data-coffee]");
const $ = (s, el = document) => el.querySelector(s);
const els = {
  list: $("[data-list]", root), stats: $("[data-stats]", root), count: $("[data-count]", root),
  q: $("[data-q]", root), filters: $("[data-filters]", root), owner: $("[data-owner]", root),
  add: $("[data-add]", root), addManual: $("[data-add-manual]", root), importBtn: $("[data-import]", root), mergeBtn: $("[data-merge]", root),
  file: $("[data-file]", root), auth: $("[data-auth]", root), signin: $("[data-signin]", root), who: $("[data-who]", root),
  dialog: $("[data-dialog]"), form: $("[data-form]"), dtitle: $("[data-dtitle]"), reading: $("[data-reading]"),
  readingText: $("[data-reading-text]"), preview: $("[data-preview]"), formCups: $("[data-form-cups]"),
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
  return [c.name, c.country, c.roaster, c.process, c.region, c.producer, c.variety, c.tastingNotes, c.notes]
    .some((v) => v && v.toLowerCase().includes(q));
}

function row(c) {
  const meta = [c.roaster, c.process, c.region, c.variety].filter(Boolean).map(esc).join(" · ");
  const extra = [c.producer && `Producer: ${esc(c.producer)}`, c.altitude && esc(c.altitude)].filter(Boolean).join(" · ");
  return `<li class="cf-row${c.photo ? " has-photo" : ""}">
    ${c.photo ? `<img class="cf-thumb" src="${c.photo}" alt="Label of ${esc(title(c))}" loading="lazy">` : ""}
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
  const avg = rated.length ? rated.reduce((s, c) => s + c.rating, 0) / rated.length : 0;
  const dist = [1, 2, 3, 4, 5].map((n) => rated.filter((c) => c.rating === n).length);
  const max = Math.max(...dist, 1);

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
    <div class="cf-stat"><b>${coffees.length}</b><span>bags tried</span></div>
    <div class="cf-stat"><b>${avg.toFixed(1)}</b><span>average cups</span></div>
    ${best ? `<div class="cf-stat"><b>${esc(best[0])}</b><span>best origin · ${(best[1].sum / best[1].n).toFixed(1)}☕</span></div>` : ""}
    ${most ? `<div class="cf-stat"><b>${esc(most[0])}</b><span>most bags · ${most[1].n}</span></div>` : ""}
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
  els.importBtn.hidden = !(isOwner && coffees.length === 0);
  refreshMerge();
  renderStats();
  render();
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
  els.importBtn.hidden = !(isOwner && coffees.length === 0);
  refreshMerge();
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

// ---------- Import from the old Apple Note (once) ----------
els.importBtn.addEventListener("click", async () => {
  if (coffees.length) return;
  els.importBtn.disabled = true;
  const rows = await (await fetch("/assets/data/coffee-history.json")).json();
  const batch = writeBatch(db);
  for (const r of rows) batch.set(doc(collection(db, "coffees")), { ...r, createdAt: serverTimestamp() });
  await batch.commit();
  els.importBtn.disabled = false;
});

// ---------- Combine label photos with entries from the old note (one-off) ----------
// assets/data/coffee-merges.json lists label uploads and the old entry each one belongs to.
// The button only shows for the owner while some of those uploads still exist.
let mergePlan = null;
const LABEL_FIELDS = ["photo", "tastingNotes", "process", "region", "producer", "variety", "altitude"];
async function refreshMerge() {
  if (!isOwner) { els.mergeBtn.hidden = true; return; }
  if (!mergePlan) {
    try { mergePlan = await (await fetch("/assets/data/coffee-merges.json", { cache: "no-store" })).json(); }
    catch { mergePlan = { merges: [], updates: [] }; }
  }
  const ids = new Set(coffees.map((c) => c.id));
  const todo = mergePlan.merges.filter((m) => ids.has(m.from) && ids.has(m.into));
  els.mergeBtn.hidden = !todo.length;
  els.mergeBtn.textContent = `Combine ${todo.length} label${todo.length === 1 ? "" : "s"} with old entries`;
}
els.mergeBtn.addEventListener("click", async () => {
  const byId = new Map(coffees.map((c) => [c.id, c]));
  const todo = mergePlan.merges.filter((m) => byId.has(m.from) && byId.has(m.into));
  if (!todo.length || !confirm(`Combine ${todo.length} label photos with their old entries?\n\n${todo.map((m) => m.label).join("\n")}`)) return;
  els.mergeBtn.disabled = true;
  try {
    const batch = writeBatch(db);
    for (const m of todo) {
      const from = byId.get(m.from), into = byId.get(m.into);
      const set = { updatedAt: serverTimestamp() };
      for (const f of LABEL_FIELDS) {
        if (!from[f] || into[f]) continue;
        if (f === "region" && from.region.toLowerCase() === (into.name || "").toLowerCase()) continue;
        set[f] = from[f];
      }
      if (m.moveToTop) { set.received = from.received || thisMonth(); set.seq = Date.now(); }
      batch.update(doc(db, "coffees", into.id), set);
      batch.delete(doc(db, "coffees", from.id));
    }
    for (const u of mergePlan.updates || []) if (byId.has(u.id)) batch.update(doc(db, "coffees", u.id), { ...u.set, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (e) {
    console.error(e);
    alert(`Couldn't combine them: ${e.message}`);
  } finally {
    els.mergeBtn.disabled = false;
  }
});

// ---------- Add / edit dialog ----------
let formRating = null;
function drawFormCups() {
  els.formCups.innerHTML = [1, 2, 3, 4, 5].map((i) =>
    `<button type="button" class="cup${formRating && i <= formRating ? " on" : ""}" data-n="${i}" aria-label="${i} cup${i > 1 ? "s" : ""}" aria-pressed="${formRating === i}">☕</button>`).join("")
    + `<span class="cf-rlabel">${formRating ? `${formRating} of 5` : "Not tried yet"}</span>`;
}
els.formCups.addEventListener("click", (e) => {
  const b = e.target.closest("[data-n]");
  if (!b) return;
  const n = Number(b.dataset.n);
  formRating = formRating === n ? null : n;
  drawFormCups();
});

function openDialog(c = null, { photo = null } = {}) {
  editing = { id: c?.id || null, photo: c?.photo || photo, seq: c?.seq };
  els.form.reset();
  for (const f of FIELDS) els.form.elements[f].value = c?.[f] || "";
  if (!c) { els.form.elements.received.value = thisMonth(); els.form.elements.roaster.value = DEFAULT_ROASTER; }
  formRating = c?.rating || null;
  drawFormCups();
  els.dtitle.textContent = c ? "Edit coffee" : "New coffee";
  els.del.hidden = !c;
  els.err.hidden = true;
  els.reading.hidden = true;
  els.preview.hidden = !editing.photo;
  if (editing.photo) els.preview.src = editing.photo;
  els.dialog.showModal();
}

els.add.addEventListener("click", () => els.file.click());
els.addManual.addEventListener("click", () => openDialog());

els.file.addEventListener("change", async () => {
  const file = els.file.files[0];
  els.file.value = "";
  if (!file) return;
  const [forAI, thumb] = await Promise.all([shrink(file, 1600, 0.85), shrink(file, 640, 0.72)]);
  openDialog(null, { photo: thumb });
  els.reading.hidden = false;
  els.readingText.textContent = "Reading the label…";
  els.save.disabled = true;
  try {
    const found = await readLabel(forAI);
    for (const f of FIELDS) if (found[f] && !els.form.elements[f].value) els.form.elements[f].value = found[f];
    if (found.roaster && !/rave/i.test(found.roaster)) els.form.elements.roaster.value = found.roaster;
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
  data.rating = formRating;
  data.photo = editing.photo || null;
  data.updatedAt = serverTimestamp();
  els.save.disabled = true;
  try {
    if (editing.id) {
      await updateDoc(doc(db, "coffees", editing.id), data);
    } else {
      await addDoc(collection(db, "coffees"), { ...data, seq: Date.now(), source: "label", createdAt: serverTimestamp() });
    }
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
- tastingNotes: the flavour notes as one comma-separated string, e.g. "Plum, milk chocolate, black tea".
Use an empty string only for a field the label doesn't mention.`;

async function readLabel(dataUrl) {
  if (LOCAL) {
    // There's no emulator for Gemini: pretend, so the flow can be tried locally.
    await new Promise((r) => setTimeout(r, 1200));
    return { roaster: "Rave Coffee", country: "Ethiopia", name: "Test Label (local mock)", region: "Guji", process: "Natural", variety: "Heirloom", altitude: "2,100 masl", tastingNotes: "Blueberry, jasmine, dark chocolate" };
  }
  await startAppCheck();
  const { getAI, getGenerativeModel, GoogleAIBackend, Schema } = await import(`${SDK}/firebase-ai.js`);
  const keys = ["roaster", "country", "name", "region", "producer", "process", "variety", "altitude", "tastingNotes"];
  const schema = Schema.object({
    properties: Object.fromEntries(keys.map((k) => [k, Schema.string()])),
    optionalProperties: keys,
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
