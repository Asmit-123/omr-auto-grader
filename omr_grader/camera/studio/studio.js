"use strict";
const $ = (id) => document.getElementById(id),
  val = (id) => $(id).value.trim();
const offline = Boolean(window.studioOffline);
const android = new URLSearchParams(location.search).has("android");
let studioGuide, guideWorkspaceActive = android || offline;
const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const el = (tag, text) => {
  const x = document.createElement(tag);
  x.textContent = text;
  return x;
};
function say(text, error = false) {
  $("status").setAttribute("role",error?"alert":"status");
  $("status").textContent = text;
  $("status").className = error ? "error" : "";
}
function wrap(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (e) {
      say(e.message || String(e), true);
    }
  };
}
function click(id, fn) {
  $(id).onclick = wrap(async (...args)=>{requireThat(storageReady||["theme","retryEngine"].includes(id),"Local storage is still opening. Reload if it remains unavailable.");requireThat(!storageSaving&&!recording,"Wait for the current save to finish.");return await fn(...args);});
}
function tell(type, body) {
  parent.postMessage(
    { isStreamlitMessage: true, type: "streamlit:" + type, ...body },
    "*",
  );
}
function height() {
  if (!android && !offline)
    tell("setFrameHeight", {
      height: Math.ceil(document.body.getBoundingClientRect().height) + 24,
    });
}
let db = { version: 1, exams: [] },
  exam,
  readout,
  raw,
  aligned,
  manual = [],
  calibrating = false,
  busy = false,
  recording = false,
  queue = [],
  stream,
  overlay = true,
  logo,
  dirty = false,
  timer,
  lastHash;
const storageKey = "omr.studio.1";
let classic, recovering = false;
function checkedLibrary(saved) {
  requireThat(
    saved?.version === 1 &&
      Array.isArray(saved.exams) &&
      saved.exams.length &&
      new Set(saved.exams.map((x) => x.id)).size === saved.exams.length,
    "Choose a valid Studio library with distinct exam IDs.",
  );
  saved.exams.forEach(validate);
  return saved;
}
async function restoreLibrary(backup) {
  checkedLibrary(backup);
  if (!confirm("Replace unreadable storage with this backup?")) return;
  await persist(backup);
  location.reload();
}
async function versions(action,value){return studioStore.versions(action,value);}
async function listVersions() {
  const items = await versions("list");
  $("versions").replaceChildren(
    ...items.map(
      (v) =>
        new Option(
          new Date(v.time).toLocaleString() +
            " · " +
            JSON.parse(v.json).exams.length +
            " exams",
          v.time,
        ),
    ),
  );
  $("recover").disabled = !items.length;
}
async function recover() {
  const item = (await versions("list")).find(
    (x) => String(x.time) === val("versions"),
  );
  requireThat(item, "Refresh the recovery list.");
  const copies = JSON.parse(item.json).exams.map((x) =>
    validate({ ...x, id: uid(), name: "Recovered · " + x.name }),
  );
  if (
    !confirm(
      "Create " +
        copies.length +
        " separate copies? Print new QR sheets for the recovered exams.",
    )
  )
    return;
  await persist({ ...db, exams: [...copies, ...db.exams], active: copies[0].id });
  loadExam(copies[0]);
  view("setup");
}
function setClassic(data) {
  classic = data;
  $("classic").hidden = $("classicNotice").hidden = !data?.key;
}
function beginExam(x) {
  requireThat(!dirty, "Save exam edits first.");
  loadExam(x);
  dirty = true;
  $("name").focus();
  say("Check the new exam, then save it.");
}
function importClassic() {
  const x = blank();
  const tokens = classic.key
    .toUpperCase()
    .trim()
    .split(/[\s,;]+/);
  requireThat(
    tokens.every((v) => /^[A-J]+$|^(10|[1-9])$/.test(v)),
    "Check the classic answer key.",
  );
  x.keys.A = tokens
    .map((v) => (/^\d+$/.test(v) ? letters[Number(v) - 1] : v))
    .join("");
  x.name = "Imported exam";
  x.counts = classic.counts || [];
  if (classic.grids?.length && x.counts.length)
    x.layout = { grids: classic.grids, corners: null };
  x.options = Math.max(
    4,
    ...x.counts,
    ...Array.from(x.keys.A, (c) => letters.indexOf(c) + 1),
  );
  requireThat(String(classic.penalty).trim(), "Check the penalty.");
  x.sections = [
    {
      label: "All",
      last: x.keys.A.length,
      points: Number(classic.points),
      penalty: Number(classic.penalty),
    },
  ];
  beginExam(validate(x));
}
function comparison() {
  const other = db.exams.find((x) => x.id === val("baseline"));
  $("comparison").replaceChildren();
  $("change").textContent =
    "Select a baseline to compare matching roll numbers.";
  if (!other) return;
  const previous = new Map(rank(other).map((x) => [norm(x.roll), x]));
  const rows = [];
  let sum = 0,
    improved = 0,
    conflicts = 0;
  for (const now of rank(exam)) {
    const old = previous.get(norm(now.roll));
    if (!old) continue;
    if (old.name && now.name && norm(old.name) !== norm(now.name)) {
      conflicts++;
      continue;
    }
    const diff = Number((now.percent - old.percent).toFixed(2));
    sum += diff;
    if (diff > 0) improved++;
    rows.push([
      now.roll,
      now.name,
      old.percent + "%",
      now.percent + "%",
      (diff > 0 ? "+" : "") + diff,
    ]);
  }
  $("change").textContent =
    (rows.length
      ? rows.length +
        " matched · " +
        improved +
        " improved · mean change " +
        (sum / rows.length).toFixed(2) +
        " percentage points"
      : "No matching results") +
    (conflicts ? " · " + conflicts + " name conflicts excluded" : "");
  table(
    "comparison",
    ["Roll", "Name", "Baseline", "Current", "Change (pp)"],
    rows,
  );
  return rows;
}

// Fixed-width numeric IDs on the Studio form. Reject poor matches or ties.
// Only used as a suggestion when machine-readable IDs are absent.
function printedRoll(image, digits) {
  if (!digits || image.width !== 1400) return "";
  const strip = canvas(36 * (digits + 1), 48),
    ctx = strip.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, -198, -315);
  function glyph(x) {
    const pixels = ctx.getImageData(x, 0, 36, 48).data;
    let left = 36,
      right = 0,
      top = 48,
      bottom = 0;
    const bits = [];
    for (let i = 0; i < 36 * 48; i++) {
      const a = i % 36,
        b = Math.floor(i / 36);
      if ((bits[i] = pixels[4 * i + 1] < 128)) {
        left = Math.min(a, left);
        right = Math.max(a, right);
        top = Math.min(b, top);
        bottom = Math.max(b, bottom);
      }
    }
    if (right - left < 8 || bottom - top < 15 || bottom - top > 34) return null;
    return Array.from(
      { length: 320 },
      (_, i) =>
        bits[
          Math.round(top + (Math.floor(i / 16) * (bottom - top)) / 19) * 36 +
            Math.round(left + ((i % 16) * (right - left)) / 15)
        ],
    );
  }
  if (glyph(digits * 36)) return "";
  const samples = Array.from({ length: digits }, (_, i) => glyph(i * 36));
  const templates = Array.from({ length: 10 }, (_, i) => {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 36, 48);
    ctx.fillStyle = "#101729";
    ctx.font = "bold 32px monospace";
    ctx.fillText(String(i), 8, 33);
    return glyph(0);
  });
  let roll = "";
  for (const sample of samples) {
    if (!sample || templates.includes(null)) return "";
    const matches = templates
      .map((t, i) => [t.filter((v, j) => v !== sample[j]).length, i])
      .sort((a, b) => a[0] - b[0]);
    if (matches[0][0] > 45 || matches[1][0] - matches[0][0] < 12) return "";
    roll += matches[0][1];
  }
  return roll;
}

async function persist(next, retain = true, options={}) {
  requireThat(!storageSaving,"Wait for the current local save to finish.");
  next=structuredClone(next);checkedLibrary(next);storageSaving=true;$("workspaceContent").inert=true;storageStatus("Saving on this device…");
  try{
    const removed=db.exams.filter(x=>!next.exams.some(n=>n.id===x.id)).map(x=>x.id);
    const revision=await studioStore.commit(JSON.stringify(next),lastHash,{retain,...options,clearScans:[...removed,...(options.clearScans||[])]});
    lastHash=revision;db=next;
    scanIndex=scanIndex.filter(x=>![...removed,...(options.clearScans||[])].includes(x.examId));
    for(const scan of options.scans||[])scanIndex=[...scanIndex.filter(x=>x.examId!==scan.examId),{examId:scan.examId,updated:scan.updated,revision:1}];
    notifyRevision();storageStatus("Saved on this device");await refreshScanIndex().catch(()=>{});
  }catch(error){storageStatus("Save failed. Previous data is unchanged. "+error.message,true);throw error;}
  finally{storageSaving=false;$("workspaceContent").inert=recording;}
}
async function saveExam(next, options={}) {
  validate(next);next={...next,updated:Date.now()};
  await persist({...db,active:next.id,exams:[next,...db.exams.filter(x=>x.id!==next.id)]},true,options);
  exam=db.exams.find(x=>x.id===next.id);fillLibrary();
}
function blank() {
  return {
    id: uid(),
    name: "Practice exam",
    keys: { A: "ABCDABCDA B".replace(" ", ""), B: "", C: "", D: "" },
    sections: [{ label: "All", last: 10, points: 1, penalty: 0 }],
    counts: [],
    bonus: [],
    cancel: [],
    roster: [],
    results: [],
    digits: 4,
    paper: "A4",
    columns: 1,
    options: 4,
    school: "",
  };
}
function fillLibrary() {
  $("library").replaceChildren(
    ...db.exams.map((x) => new Option(x.name + " · " + x.results.length, x.id)),
  );
  $("library").value = exam.id;
  $("activeExam").textContent=exam.name;$("activeSummary").textContent=exam.keys.A.length+" questions · "+exam.results.length+" results";
}
function loadExam(x) {
  exam = x;
  $("activeExam").textContent=x.name;$("activeSummary").textContent=x.keys.A.length+" questions · "+x.results.length+" results";
  dirty = false;
  fillLibrary();
  clearScan();
  queue = [];
  $("queue").textContent = "";
  for (const k of ["name", "school", "digits", "paper", "columns", "options"])
    $(k).value = x[k] ?? "";
  for (const k of ["bonus", "cancel", "counts"]) $(k).value = x[k].join(", ");
  $("sections").value = x.sections
    .map((s) => [s.label, s.last, s.points, s.penalty].join(", "))
    .join("\n");
  $("roster").value = x.roster
    .map((s) => [s.roll, s.name].map((v) => '"' + v.replace(/"/g, '""') + '"').join(","))
    .join("\n");
  for (const k of sets) $("key" + k).value = x.keys[k];
  for (const id of ["paperSet", "set", "group"])
    $(id).replaceChildren(
      ...sets.filter((k) => x.keys[k]).map((k) => new Option("Set " + k, k)),
    );
  $("template").textContent = x.layout
    ? "Saved layout · " +
      x.layout.grids.join(" + ") +
      " rows" +
      (x.layout.corners ? " · calibrated" : "")
    : "No locked layout. Learn one from a verified scan.";
  $("scanTitle").textContent = x.name + " · " + x.keys.A.length + " questions";
  $("forget").hidden = !x.layout;
  $("paperRoll").value = "";
  $("logo").value = "";
  $("instructions").value = x.instructions || "";
  $("rolls").replaceChildren(
    ...x.roster.map((r) => new Option(r.name, r.roll)),
  );
  logo = null;
  if (x.badge) {
    const img = new Image();
    img.onload = () => {
      if (exam.id === x.id && img === logo && !$("design").hidden) design();
    };
    img.src = x.badge;
    logo = img;
  }
}
function readForm() {
  const keys = Object.fromEntries(
    sets.map((k) => [
      k,
      val("key" + k)
        .replace(/[,\s]+/g, "")
        .toUpperCase(),
    ]),
  );
  const sections = val("sections")
    ? val("sections")
        .split(/\r?\n/)
        .map((row) => {
          const a = row.split(",").map((x) => x.trim());
          requireThat(
            a.length === 4 && a.every(Boolean),
            "Use four values per section.",
          );
          return {
            label: a[0],
            last: Number(a[1]),
            points: Number(a[2]),
            penalty: Number(a[3]),
          };
        })
    : [{ label: "All", last: keys.A.length, points: 1, penalty: 0 }];
  const counts = list(val("counts"));
  requireThat(
    !exam.layout || counts.join() === exam.counts.join(),
    "Reset the locked layout before changing counts.",
  );
  return validate({
    ...exam,
    keys,
    sections,
    counts,
    name: val("name"),
    bonus: list(val("bonus")),
    cancel: list(val("cancel")),
    roster: parseRoster(val("roster")),
  });
}
async function saveForm() {
  let draft;try{draft=readForm();}catch(error){frontendFormError(error);throw error;}
  if (exam.results.length) {
    const changed = exam.results.filter(
      (r) => grade(exam, r).score !== grade(draft, r).score,
    ).length;
    if (
      !confirm(
        "Regrade " +
          exam.results.length +
          " saved students with these settings? " +
          changed +
          " scores will change. Original responses will be preserved.",
      )
    )
      return;
  }
  await saveExam(draft);
  loadExam(exam);
  say("Saved. Reports now use these keys and rules.");
}
function view(id) {
  requireThat(storageReady,"Local storage is still opening.");
  if (storageSaving || recording || busy || readingName) throw Error("Wait for reading to finish or cancel name reading first.");
  requireThat(
    !dirty || id === "setup",
    "Save your exam edits before continuing.",
  );
  if (id !== "scan") stopCamera();
  if (["home", "legacy", "setup", "design", "data"].includes(id) && (raw || queue.length)) {
    canLeaveScan();
    if (
      !confirm(
        "Keep this unfinished scan on this device and leave it for later?",
      )
    )
      return;
    queue = [];
    clearScan();
  }
  document.querySelectorAll("section").forEach((s) => (s.hidden = s.id !== id));
  document.querySelectorAll("nav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === id);
    if (b.dataset.view === id || (id==="legacy" && b.dataset.view==="home")) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("activeContext").hidden=["home","legacy"].includes(id);
  if(id==="home")renderWorkspace();
  say("");
  if (id === "results") reports();
  if (id === "design") design();
  if (id === "data") {
    storageInfo();refreshStorageInfo().catch(e=>say(e.message,true));
    listVersions().catch(() =>
      say("Recovery unavailable. Export a backup.", true),
    );
  }
  window.scrollTo(0, 0);
  frontendView(id);height();
}
function storageInfo() {
  const date = localStorage.getItem("omr.studio.backup");
  $("storageInfo").textContent =
    db.exams.length +
    " exams · " +
    db.exams.reduce((n, x) => n + x.results.length, 0) +
    " results · Last backup requested " +
    (date ? new Date(+date).toLocaleString() : "never");
}
async function download(name, blob) {
  if (android) {
    const token=uid();
    const opened=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{nativeDestinations.delete(token);reject(Error("Save was not confirmed. Check your folder before trying again."));},300000);nativeDestinations.set(token,{resolve,reject,timer});});
    LocalExport.chooseStudioStream(name.split(".").pop(),token);
    await opened;
    try{
      for(let offset=0;offset<blob.size;offset+=262144){
        const bytes=new Uint8Array(await blob.slice(offset,offset+262144).arrayBuffer());let text="";
        for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
        requireThat(LocalExport.appendStream(btoa(text)),"File write failed. Discard the partial export and try again.");
      }
      requireThat(LocalExport.closeStream(),"File could not be closed. Check the destination and try again.");
    }catch(error){LocalExport.closeStream();throw error;}
  } else {
    const a = el("a", "");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
}
async function excelLibrary() {
  if (!window.ExcelJS)
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.onerror = () => reject(Error("Spreadsheet module unavailable."));
      script.src = "excel.js";
      document.head.append(script);
    });
}
async function importRoster() {
  const f = $("rosterFile").files[0];
  if (!f) return;
  requireThat(f.size < 3000000, "Choose a roster below 3 MB.");
  let lines;
  if (/\.xlsx$/i.test(f.name)) {
    await excelLibrary();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await f.arrayBuffer());
    const sheet = wb.worksheets[0];
    requireThat(sheet.rowCount <= 5001, "Choose a roster up to 5000 students.");
    lines = [];
    sheet.eachRow((row) =>
      lines.push([row.getCell(1).text, row.getCell(2).text].map((v) => '"' + v.replace(/"/g, '""') + '"').join(",")),
    );
  } else lines = (await f.text()).split(/\r?\n/);
  const header = parseRoster(lines[0])[0];
  requireThat(
    header && /^roll(?: number)?$/i.test(header.roll) && /^name$/i.test(header.name),
    "First row must be Roll,Name.",
  );
  $("roster").value = lines.slice(1).join("\n");
  dirty = true;
  say("Check the names and save the roster.");
}
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
async function bitmap(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
async function fileImage(file) {
  requireThat(file && file.size <= 25 * 1024 ** 2, "Use a photo below 25 MB.");
  const url = URL.createObjectURL(file);
  try {
    return await bitmap(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function copyTo(target, source) {
  target.width = source.width;
  target.height = source.height;
  target.getContext("2d").drawImage(source, 0, 0);
}
function writePDF(c, name) {
  // One high-resolution JPEG page, with byte offsets for the PDF cross-reference table.
  const width = c.height === 1812 ? 612 : 595,
    height = c.height === 1812 ? 792 : 842;
  const bytes = Uint8Array.from(
    atob(c.toDataURL("image/jpeg", 0.97).split(",")[1]),
    (v) => v.charCodeAt(0),
  );
  const parts = [],
    offsets = [0];
  let length = 0;
  function add(part) {
    parts.push(part);
    length += part.length;
  }
  function obj(n, content) {
    offsets[n] = length;
    add(n + " 0 obj\n" + content + "\nendobj\n");
  }
  add("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Count 1 /Kids [3 0 R] >>");
  obj(
    3,
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
      width +
      " " +
      height +
      "] /Resources << /XObject << /PageImage 5 0 R >> >> /Contents 4 0 R >>",
  );
  const draw = "q " + width + " 0 0 " + height + " 0 0 cm /PageImage Do Q\n";
  obj(4, "<< /Length " + draw.length + " >>\nstream\n" + draw + "endstream");
  offsets[5] = length;
  add(
    "5 0 obj\n<< /Type /XObject /Subtype /Image /Width " +
      c.width +
      " /Height " +
      c.height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
      bytes.length +
      " >>\nstream\n",
  );
  add(bytes);
  add("\nendstream\nendobj\n");
  const start = length;
  add("xref\n0 6\n0000000000 65535 f \n");
  for (const p of offsets.slice(1))
    add(String(p).padStart(10, "0") + " 00000 n \n");
  add("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return download(name, new Blob(parts, { type: "application/pdf" }));
}

function formSettings() {
  const f = {
    paper: val("paper"),
    school: val("school"),
    instructions: val("instructions"),
    badge: logo?.src || null,
    columns: Number(val("columns")),
    digits: Number(val("digits")),
    options: Number(val("options")),
  };
  for (const [k, a, b] of [
    ["columns", 1, 5],
    ["digits", 0, 6],
    ["options", 2, 10],
  ])
    requireThat(
      val(k) !== "" && Number.isInteger(f[k]) && f[k] >= a && f[k] <= b,
      "Check " + k + " (" + a + "–" + b + ").",
    );
  return f;
}
function design() {
  $("designIssue").textContent = "";
  $("print").disabled = true;
  const page = $("sheet");
  page.width = 1400;
  page.height = val("paper") === "Letter" ? 1812 : 1980;
  try {
    const f = formSettings(),
      set = val("paperSet"),
      roll = val("paperRoll"),
      n = exam.keys.A.length;
    requireThat(
      !roll || /^[a-zA-Z0-9_-]{1,24}$/.test(roll),
      "Use letters, digits, - or _ in a printed roll.",
    );
    const counts = exam.counts.length ? exam.counts : Array(n).fill(f.options);
    for (const s of sets) if (exam.keys[s]) checkKey(exam.keys[s], counts);
    const tallest = Math.ceil(n / f.columns),
      maximum = Math.max(...counts),
      span = 1210 / f.columns;
    const dx = Math.floor((span - 70) / maximum),
      dy = Math.floor((page.height - 680) / tallest);
    requireThat(
      n >= f.columns && dx >= 32 && dy >= 32,
      "Adjust the number of columns to keep every bubble readable.",
    );
    const ctx = page.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1400, page.height);
    ctx.fillStyle = "#101729";
    ctx.strokeStyle = "#101729";
    const text = (str, x, y, size = 22, max = 540) => {
      ctx.font = "600 " + size + "px sans-serif";
      ctx.fillText(str, x, y, max);
    };
    const ring = (x, y, r) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    for (const [x, y, r] of [
      [50, 50, 29],
      [1350, 50, 15],
      [1350, page.height - 50, 15],
      [50, page.height - 50, 15],
    ])
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    if (logo) {
      requireThat(logo.naturalWidth, "Wait for the logo or remove it.");
      ctx.drawImage(logo, 108, 69, 64, 64);
    }
    text(f.school || "EXAM STUDIO", logo ? 190 : 110, 110, 26, 470);
    text(exam.name, 110, 170, 36, 555);
    text("SET " + set + "    /    " + n + " QUESTIONS", 110, 215, 24);
    text("Name  ________________________", 110, 298, 23);
    if (/^\d+$/.test(roll) && roll.length === f.digits) {
      text("Roll", 110, 348, 23);
      ctx.font = "bold 32px monospace";
      Array.from(roll, (digit, i) => ctx.fillText(digit, 206 + i * 36, 348));
    } else text("Roll   " + (roll || "________________________"), 110, 348, 23);
    text(f.digits ? "ROLL   /   ONE DIGIT PER LINE" : "", 705, 107, 21);
    ctx.lineWidth = 2;
    if (f.digits)
      for (let j = 0; j < 10; j++) {
        text(j, 734 + j * 42, 149, 17);
        for (let i = 0; i < f.digits; i++) ring(740 + j * 42, 180 + 48 * i, 13);
      }
    const code = qrcode(0, "M");
    code.addData(["OMR1", exam.id, set, roll].join("|"));
    code.make();
    const modules = code.getModuleCount(),
      unit = Math.floor(175 / modules);
    for (let y = 0; y < modules; y++)
      for (let x = 0; x < modules; x++)
        if (code.isDark(y, x))
          ctx.fillRect(1170 + x * unit, 120 + y * unit, unit, unit);
    text(
      f.instructions ||
        "Fill one bubble completely. Work down each column, then move right.",
      110,
      465,
      22,
      1100,
    );
    const radius = Math.floor(Math.min(18, dx * 0.29, dy * 0.29));
    let index = 0;
    const grids = [],
      positions = [];
    for (let col = 0; col < f.columns; col++) {
      const length = Math.ceil((n - index) / (f.columns - col)),
        x0 = Math.round(150 + span * col),
        y0 = 560;
      grids.push(length);
      ctx.lineWidth = 3;
      ctx.strokeRect(x0, y0, dx * maximum, dy * length);
      for (let j = 0; j < maximum; j++)
        text(letters[j], x0 + dx * (j + 0.5) - 7, y0 - 13, 19);
      for (let i = 0; i < length; i++, index++) {
        const y = y0 + (i + 0.5) * dy;
        text(index + 1, x0 - 47, y + 6, 19, 40);
        positions.push([]);
        for (let j = 0; j < counts[index]; j++) {
          const x = x0 + (j + 0.5) * dx;
          ring(x, y, radius);
          positions[index].push([x, y, radius]);
        }
      }
    }
    text(
      "OMR  /  " +
        set +
        "     •     " +
        exam.sections.map((s) => s.label + " to " + s.last).join("    /    "),
      100,
      page.height - 55,
      18,
      1180,
    );
    page.positions = positions;
    page.grids = grids;
    $("print").disabled = false;
  } catch (e) {
    $("designIssue").textContent = e.message;
  }
}
function decodeCode(source) {
  // Studio forms have an isolated square reserved for a single QR code.
  // Pure mode avoids confusing nearby roll bubbles with finder patterns.
  if (source.width === 1400 && [1812, 1980].includes(source.height)) {
    try {
      const tile = canvas(198, 198);
      tile
        .getContext("2d")
        .drawImage(source, 1158, 108, 198, 198, 0, 0, 198, 198);
      const bitmap = new ZXing.BinaryBitmap(
        new ZXing.HybridBinarizer(
          new ZXing.HTMLCanvasElementLuminanceSource(tile),
        ),
      );
      const hints = new Map([[ZXing.DecodeHintType.PURE_BARCODE, true]]);
      const value = new ZXing.QRCodeReader().decode(bitmap, hints).getText();
      if (value.startsWith("OMR1|")) return value;
    } catch (_) {
      /* Try the full detector on other sizes and codes. */
    }
  }
  const reader = new ZXing.MultiFormatReader();
  for (const area of [
    [
      source.width * 0.8,
      source.height * 0.025,
      source.width * 0.2,
      source.height * 0.21,
    ],
    [0, 0, source.width, source.height],
  ]) {
    try {
      const c = canvas(Math.round(area[2]), Math.round(area[3]));
      c.getContext("2d").drawImage(source, ...area, 0, 0, c.width, c.height);
      const image = new ZXing.BinaryBitmap(
        new ZXing.HybridBinarizer(
          new ZXing.HTMLCanvasElementLuminanceSource(c),
        ),
      );
      return reader.decode(image).getText();
    } catch (_) {
      reader.reset();
    }
  }
  return "";
}
function identity() {
  const student = exam.roster.find((x) => norm(x.roll) === norm(val("roll")));
  $("student").value = student?.name || "";
}
let namePoints = [], selectingName = false, readingName = false, nameGeneration = 0, nameRuntime = null;
function resetNameRead() {
  nameRuntime?.cancelNameReading();
  readingName=false;$("nameRead").disabled=false;$("nameCancel").hidden=true;
  namePoints = []; selectingName = false; nameGeneration++;
  $("namePreview").hidden = true;
  $("nameStatus").textContent = "Verify every suggested name before saving.";
}
async function readCandidateName() {
  requireThat(raw && namePoints.length === 2 && !busy && !readingName, "Select the name area first.");
  const generation = nameGeneration, previous = val("student"), previousRoll = val("roll");
  const [a,b] = namePoints;
  const bounds = [Math.min(a[0],b[0])*raw.width,Math.min(a[1],b[1])*raw.height,
    Math.max(a[0],b[0])*raw.width,Math.max(a[1],b[1])*raw.height];
  const mode=val("nameMode");
  if(mode!=="bubbles"&&android&&window.LocalExport?.ocrStatus)requireThat(JSON.parse(LocalExport.ocrStatus()).ready,"Import the OCR pack first, or enter the name manually.");
  readingName = true; $("nameCancel").hidden=false; $("nameRead").disabled = true; $("verified").checked = false;
  $("nameStatus").textContent = "Reading locally. First use loads the bundled model…";
  try {
    let suggestion;
    if(mode === "bubbles") {
      const pixels=raw.getContext("2d").getImageData(0,0,raw.width,raw.height);
      suggestion=bubbleName(pixels.data,raw.width,raw.height,bounds,Number(val("nameColumns")));
    } else {
      const [x,y,right,bottom]=bounds, crop=canvas(Math.ceil(right-x),Math.ceil(bottom-y));
      requireThat(crop.width>=20 && crop.height>=12,"Select a readable name line.");
      crop.getContext("2d").drawImage(raw,x,y,right-x,bottom-y,0,0,crop.width,crop.height);
      const rgba=crop.getContext("2d").getImageData(0,0,crop.width,crop.height).data;
      let dark=0;
      for(let i=0;i<rgba.length;i+=4) if(rgba[i]+rgba[i+1]+rgba[i+2]<450) dark++;
      requireThat(dark>20 && dark/(rgba.length/4)<.65,"No clear text line in this area.");
      copyTo($("namePreview"),crop); $("namePreview").hidden=false;
      nameRuntime=await import("./name-client.js");
      if(generation!==nameGeneration)return;
      const result=await nameRuntime.readName(crop.toDataURL("image/png"),mode);
      if(mode==="handwritten") {
        const vote=result;
        if(!vote.name) throw Error("Handwriting readings disagree"+(vote.candidates.length?" ("+vote.candidates.join(" / ")+")":"")+". Verify the spelling manually.");
        suggestion=vote.name;
      } else suggestion=result.name;
    }
    if(generation !== nameGeneration) return;
    requireThat(val("student")===previous && val("roll")===previousRoll,"Student details changed. Read the name again.");
    const rosterName=exam.roster.find(r=>norm(r.roll)===norm(val("roll")))?.name;
    if(rosterName && norm(rosterName)!==norm(suggestion)) {
      $("nameStatus").textContent="Read “"+suggestion+"”, which differs from roster name “"+rosterName+"”. Check identity manually.";
      return;
    }
    $("student").value=suggestion;saveScanSoon();
    $("verified").checked=false;
    $("nameStatus").textContent="Suggested name “"+suggestion+"”. Verify spelling and the roll number before saving.";
  } catch(e) {
    if(generation===nameGeneration) $("nameStatus").textContent=e.message+" You can enter the name manually.";
  } finally { if(generation===nameGeneration){readingName=false; $("nameRead").disabled=false; $("nameCancel").hidden=true;} }
}
function clearScan() {
  cancelScanSave();aligned?.close?.();
  resetNameRead();
  raw = null;
  aligned = null;
  readout = null;
  manual = [];
  calibrating = false;
  for (const id of ["original", "tools", "review"]) $(id).hidden = true;
  for (const id of ["original", "marked"]) $(id).width = 0;
  for (const id of ["student", "roll", "photos"]) $(id).value = "";
  $("set").selectedIndex = 0;
  $("verified").checked = false;
  $("answers").replaceChildren();
  $("queue").textContent = queue.length ? queue.length + " photos waiting" : "";
}
function showRaw() {
  copyTo($("original"), raw);
  $("original").hidden = $("tools").hidden = false;
  $("tip").textContent =
    "Check that the top of the page is upright. Use Set corners to crop an existing printed grid.";
  $("review").hidden = true;
  $("verified").checked = false;
  readout = null;
}
function photo(source) {
  clearScan();
  const scale = Math.min(1, 2200 / Math.max(source.width, source.height));
  raw = canvas(
    Math.round(source.width * scale),
    Math.round(source.height * scale),
  );
  raw.getContext("2d").drawImage(source, 0, 0, raw.width, raw.height);
  if (exam.layout?.corners) manual = exam.layout.corners.map((p) => p.slice());
  showRaw();
  if (manual.length) drawCorners();
  say("Photo ready. Verify the selected area.");saveScanSoon();
}
function drawCorners() {
  copyTo($("original"), raw);
  const c = $("original").getContext("2d");
  c.lineWidth = Math.max(3, raw.width / 180);
  c.strokeStyle = "#e65510";
  c.fillStyle = "#e65510";
  c.beginPath();
  for (const [u, v] of manual) {
    const x = u * raw.width,
      y = v * raw.height;
    c.lineTo(x, y);
    c.fillRect(x - 7, y - 7, 14, 14);
  }
  if (manual.length === 4) c.closePath();
  c.stroke();
  $("tip").textContent =
    manual.length === 4
      ? "Verify all answer bubbles are inside the outline."
      : "Tap the " +
        ["top left", "top right", "bottom right", "bottom left"][
          manual.length
        ] +
        " corner of the answer area.";
}
function point(evt) {
  const rect = evt.currentTarget.getBoundingClientRect();
  return [
    (evt.clientX - rect.left) / rect.width,
    (evt.clientY - rect.top) / rect.height,
  ];
}
async function nextPhoto() {
  requireThat(!busy, "Reading a sheet.");
  if (!queue.length) {
    say("No photos waiting.");
    return;
  }
  const image = await fileImage(queue.shift());
  photo(image);
  await read();
}
let requestId, requestKind, started;
function reviewImage(c) {
  copyTo(c, aligned);
  if (!$("light").checked) return;
  // Estimate paper brightness at a coarse scale, then interpolate smoothly.
  // Never feed the display canvas back to the scanner.
  const width = 24,
    height = 24;
  const small = canvas(width, height),
    sc = small.getContext("2d");
  sc.drawImage(aligned, 0, 0, width, height);
  const cells = sc.getImageData(0, 0, width, height).data;
  const ctx = c.getContext("2d");
  for (let top = 0; top < c.height; top += 96) {
    const strip = ctx.getImageData(
      0,
      top,
      c.width,
      Math.min(96, c.height - top),
    );
    for (let y = 0; y < strip.height; y++) {
      const v = Math.max(0, ((top + y) * height) / c.height - 0.5),
        j = Math.floor(v),
        dy = v - j;
      for (let x = 0; x < c.width; x++) {
        const u = Math.max(0, (x * width) / c.width - 0.5),
          i = Math.floor(u),
          dx = u - i;
        const a = 4 * (j * width + i) + 1,
          b = a + (i < width - 1 ? 4 : 0),
          step = j < height - 1 ? 4 * width : 0;
        const paper =
          (cells[a] * (1 - dx) + cells[b] * dx) * (1 - dy) +
          (cells[a + step] * (1 - dx) + cells[b + step] * dx) * dy;
        const gain = Math.max(1, 235 / Math.max(100, paper)),
          k = 4 * (y * c.width + x);
        for (let t = 0; t < 3; t++) strip.data[k + t] *= gain;
      }
    }
    ctx.putImageData(strip, 0, top);
  }
}
async function read() {
  requireThat(raw && !busy, "Choose a sheet first.");
  const source=raw,generation=scanGeneration;
  if(!engineAvailable)say("Waiting for the offline engine…");
  await waitForEngine();if(raw!==source||generation!==scanGeneration)return;
  requireThat(!busy,"Wait for reading to finish.");
  requireThat(
    !calibrating && (!manual.length || manual.length === 4),
    "Finish selecting four corners first.",
  );
  readout = null;
  $("verified").checked = false;
  $("review").hidden = true;
  const job = {
    mode: "studio",
    id: uid(),
    count: exam.keys.A.length,
    digits: exam.digits,
    paper: exam.paper,
    corners: manual.length ? manual : null,
    width: raw.width,
    height: raw.height,
  };
  busy = true;
  started = performance.now();
  requestId = job.id;requestKind="studio";
  $("read").disabled = true;
  say("Reading the grid…");
  clearTimeout(timer);
  timer = setTimeout(() => {
    busy = false;
    requestId = null;
    $("read").disabled = false;
    say("Scan timed out. Retry with a smaller image.", true);
  }, 120000);
  if (android || offline) {
    job.pixels = raw
      .getContext("2d")
      .getImageData(0, 0, raw.width, raw.height).data.buffer;
    if (offline) window.studioWorker.postMessage(job, [job.pixels]);
    else parent.postMessage(job, location.origin, [job.pixels]);
  } else {
    job.image = raw.toDataURL("image/jpeg", 0.98).split(",")[1];
    tell("setComponentValue", { value: job, dataType: "json" });
  }
}
async function receive(data) {
  if (!requestId || data?.id !== requestId) return;
  clearTimeout(timer);
  requestId = null;
  const kind=requestKind;requestKind=null;
  try {
    if (data.error) throw Error(data.error);
    if(kind==="teacher"){busy=false;receiveTeacherKey(data);return;}
    const counts = data.rows.map((q) => q.count);
    if (exam.counts.length)
      requireThat(
        counts.join() === exam.counts.join(),
        "Sheet differs from the saved option counts.",
      );
    if (exam.layout)
      requireThat(
        data.grids.join() === exam.layout.grids.join(),
        "Column lengths differ from the verified template.",
      );
    aligned = await bitmap("data:image/jpeg;base64," + data.image);
    const code = decodeCode(aligned) || decodeCode(raw);
    let roll = "",
      set = "";
    if (code.startsWith("OMR1|")) {
      const [, id, variant, idRoll] = code.split("|");
      requireThat(
        id === exam.id && sets.includes(variant) && exam.keys[variant],
        "This code belongs to another exam or an unavailable set.",
      );
      set = variant;
      roll = idRoll || "";
      $("set").value = set;
    } else if (/^[\w-]{1,40}$/.test(code)) roll = code;
    requireThat(
      !(data.roll && roll && norm(data.roll) !== norm(roll)),
      "Roll bubbles disagree with the printed ID. Check the original sheet.",
    );
    const suggestion =
      data.aligned && !roll && !data.roll
        ? printedRoll(aligned, exam.digits)
        : "";
    if (suggestion)
      data.warnings.push(
        "Possible printed roll " + suggestion + ". Verify and enter manually.",
      );
    if (roll || data.roll) {
      $("roll").value = roll || data.roll;
      identity();
    }
    const warnings = [...data.warnings];
    if (!set && $("set").options.length > 1) $("set").selectedIndex = -1;
    if (!set) warnings.push("Select the correct paper set manually.");
    if (!roll && !data.roll) warnings.push("Enter and verify the roll number.");
    if (!data.aligned)
      warnings.push(
        data.rotated
          ? "Rotated 90°. Check the first question."
          : "Verify the page is upright.",
      );
    data.image = null;
    readout = {
      ...data,
      set,
      counts,
      picks: data.rows.map((q) => q.picks.slice()),
      pending: new Set(
        data.rows.flatMap((q, i) =>
          q.reason || q.confidence !== "Clear" ? [i] : [],
        ),
      ),
    };
    $("duration").textContent =
      "Read and align · " +
      ((performance.now() - started) / 1000).toFixed(2) +
      " s";
    $("review").hidden = false;
    $("notice").textContent =
      "Rows per panel · " + data.grids.join(" + ") + ". " + warnings.join(" ");
    overlay = true;
    $("overlay").textContent = "Hide marks";
    renderPicks();
    say(
      "Read " +
        counts.length +
        " questions. " +
        readout.pending.size +
        " need review.",
    );
  } finally {
    busy = false;
    saveScanSoon();
    $("read").disabled = false;$("teacherPhoto").disabled=false;$("teacherPhoto").value="";
  }
}
window.addEventListener(
  "message",
  wrap(async (e) => {
    if (e.source !== parent) return;
    if (android) {
      if (e.origin !== location.origin) return;
      if(e.data.studioDestination){const {token,opened}=e.data.studioDestination,ticket=nativeDestinations.get(token);if(!ticket){if(opened)LocalExport.closeStream();return;}nativeDestinations.delete(token);clearTimeout(ticket.timer);if(opened)ticket.resolve();else ticket.reject(Error("Save cancelled or destination unavailable. Nothing was marked exported."));return;}
      if (e.data.engineState) return setEngineState(e.data.engineState);
      if (e.data.workspaceCatalog) return setWorkspace(e.data.workspaceCatalog);
      if (e.data.classic) return setClassic(e.data.classic);
      if (e.data.pause) stopCamera();
      else await receive(e.data);
    } else if (e.data.type === "streamlit:render") {
      setClassic(e.data.args.classic);setWorkspace(e.data.args.workspace);
      guideWorkspaceActive=e.data.args.active!==false;
      if(!guideWorkspaceActive)studioGuide?.dismiss(false,false);
      if(e.data.args.active===false){stopCamera();if(readingName)$("nameCancel").click();}
      await receive(e.data.args.reply);
      studioGuide?.maybeStart();
    }
  }),
);
function toggle(i, j) {
  requireThat(!storageSaving,"Wait for the save to finish.");
  const a = readout.picks[i];
  if (a.includes(j)) a.splice(a.indexOf(j), 1);
  else a.push(j);
  a.sort((x, y) => x - y);
  readout.pending.add(i);
  $("verified").checked = false;
  renderPicks();
}
function currentRecord() {
  return {
    roll: val("roll"),
    name: val("student"),
    set: val("set"),
    counts: readout.counts,
    picks: readout.picks,
    detected: readout.rows.map((q) => q.picks),
    margins: readout.rows.map((q) => q.margin),
    flags: readout.rows.map((q) => q.reason || q.confidence),
    timestamp: Date.now(),
  };
}
function renderPicks() {
  saveScanSoon();
  const focused=document.activeElement?.dataset.reviewKey;
  const box = $("answers"),
    pos = box.scrollTop;
  box.replaceChildren();
  const c = $("marked");
  reviewImage(c);
  const ctx = c.getContext("2d");
  readout.rows.forEach((q, i) => {
    const row = el("div", ""),
      pending = readout.pending.has(i);
    row.setAttribute("role","group");row.setAttribute("aria-labelledby","questionTitle"+i);
    row.append(
      el(
        "h3",
        "Q" +
          (i + 1) +
          " · " +
          (q.reason || q.confidence) +
          " · margin " +
          Math.round(100 * q.margin) +
          " pp",
      ),
      el("br", ""),
    );
    row.firstElementChild.id="questionTitle"+i;row.firstElementChild.tabIndex=-1;
    const description=el("span","Detected: "+(q.picks.map(j=>letters[j]).join(" + ")||"blank")+". Current: "+(readout.picks[i].map(j=>letters[j]).join(" + ")||"blank")+". "+(pending?"Confirmation required.":"No pending confirmation."));description.className="sr-only";description.id="questionDescription"+i;row.append(description);row.setAttribute("aria-describedby",description.id);
    row.title = "Distance from the ink threshold in percentage points";
    if (pending) row.className = "flagged";
    for (let j = 0; j < q.count; j++) {
      const b = el("button", letters[j]);
      b.dataset.reviewKey="pick:"+i+":"+j;b.setAttribute("aria-label","Question "+(i+1)+" option "+letters[j]);b.setAttribute("aria-pressed",String(readout.picks[i].includes(j)));
      b.onclick = wrap(() => toggle(i, j));
      if (readout.picks[i].includes(j)) {
        b.className = "active";
        if (overlay && q.centres[j]) {
          const [x, y] = q.centres[j];
          ctx.beginPath();
          ctx.strokeStyle = "#3860ff";
          ctx.lineWidth = Math.max(3, c.width / 400);
          ctx.arc(
            x * c.width,
            y * c.height,
            Math.max(9, c.width * 0.012),
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
      }
      row.append(b);
    }
    if (pending) {
      const ok = el(
        "button",
        "Confirm " +
          (readout.picks[i].map((j) => letters[j]).join("+") || "blank"),
      );
      ok.dataset.reviewKey="confirm:"+i;ok.setAttribute("aria-label","Confirm question "+(i+1)+": "+(readout.picks[i].map(j=>letters[j]).join(" plus ")||"blank"));
      ok.onclick = () => {
        readout.pending.delete(i);
        renderPicks();
      };
      row.append(ok);
    }
    box.append(row);
  });
  box.scrollTop = pos;frontendRegion("answers","Question review controls");frontendRestoreReview(focused);
  $("flag").textContent = "Review · " + readout.pending.size;
  $("record").disabled = true;
  try {
    requireThat(val("set"), "Select the paper set.");
    const s = grade(exam, currentRecord());
    requireThat(
      !readout.set || readout.set === val("set"),
      "Set differs from QR code.",
    );
    $("score").textContent =
      "Preview · " + s.score + " / " + s.total + " · " + s.percent + "%";
    $("record").disabled = readout.pending.size > 0;
  } catch (e) {
    $("score").textContent = e.message;
  }
}
function table(id, heads, rows) {
  const t = el("table", ""),
    tr = t.createTHead().insertRow();
  const caption=t.createCaption();caption.className="sr-only";caption.textContent=$(id).closest(".card")?.querySelector("h2")?.textContent||id;
  heads.forEach((v) => {const th=el("th",v);th.scope="col";tr.append(th);});
  const body=t.createTBody();
  for (const row of rows) {
    const r = body.insertRow();
    for (const v of row)
      r.insertCell().append(v instanceof Node ? v : document.createTextNode(v));
  }
  $(id).replaceChildren(t);frontendRegion(id,caption.textContent+" table");
}
const heads = [
    "Rank",
    "Roll",
    "Name",
    "Set",
    "Score",
    "Total",
    "%",
    "Percentile",
  ],
  itemHeads = ["Q", "Key", "Difficulty", "Discrimination", "Top distractor"];
function detail(s) {
  return [
    s.rank,
    s.roll,
    s.name,
    s.set,
    s.score,
    s.total,
    s.percent,
    s.percentile,
  ];
}
function reports() {
  const all = rank(exam);
  $("metrics").replaceChildren();
  for (const [name, num] of [
    ["Graded", all.length],
    [
      "Average",
      all.length
        ? (all.reduce((n, x) => n + x.percent, 0) / all.length).toFixed(1) + "%"
        : "—",
    ],
    ["Highest", all.length ? all[0].percent + "%" : "—"],
    ["Roster", exam.roster.length],
  ]) {
    const d = el("div", name);
    d.append(el("b", num));
    $("metrics").append(d);
  }
  $("bars").replaceChildren();
  for (let k = 0; k < 5; k++) {
    const n = all.filter(
      (s) => Math.min(4, Math.floor(s.percent / 20)) === k,
    ).length;
    const b = el(
        "div",
        k * 20 + (k === 4 ? "–100%" : "–<" + (k + 1) * 20 + "%"),
      ),
      bar = el("span", "");
    bar.style.width = (100 * n) / Math.max(1, all.length) + "%";
    b.append(bar, el("b", n));
    $("bars").append(b);
  }
  const missing = exam.roster.filter(
    (x) => !all.some((s) => norm(s.roll) === norm(x.roll)),
  );
  $("absent").textContent = exam.roster.length
    ? "Not graded · " +
      (missing.map((x) => x.roll + " " + x.name).join(", ") || "None")
    : "Add a roster to see absent students.";
  table(
    "ranking",
    [...heads, "Report"],
    all.map((s) => {
      const b = el("button", "PDF");
      b.onclick = wrap(() => reportPDF(s));
      return [...detail(s), b];
    }),
  );
  table("items", itemHeads, analyse(all, val("group")));
  $("excel").disabled = !all.length;
  const baseline = val("baseline");
  $("baseline").replaceChildren(
    new Option("Choose exam", ""),
    ...db.exams
      .filter((x) => x.id !== exam.id)
      .map((x) => new Option(x.name, x.id)),
  );
  $("baseline").value = baseline;
  comparison();
  historyReport();
}
function historyReport() {
  const history = [];
  if (val("history"))
    for (const x of db.exams) {
      const s = rank(x).find((s) => norm(s.roll) === norm(val("history")));
      if (s) history.push([x.name, s.name, s.percent + "%"]);
    }
  $("trend").className = "scroll";
  table("trend", ["Exam", "Name", "Score"], history);
}
function reportPDF(s) {
  const page = canvas(1400, 1980),
    c = page.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, page.width, page.height);
  const text = (str, x, y, size = 24, w = 1170, color = "#18233b") => {
    c.fillStyle = color;
    c.font = "600 " + size + "px sans-serif";
    c.fillText(str, x, y, w);
  };
  text("OMR   /   STUDENT REPORT", 86, 113, 26, 1170, "#5141ca");
  text(exam.name, 86, 191, 54);
  text(s.name + "   •   " + s.roll + "   •   Set " + s.set, 86, 255, 30);
  text(
    s.score +
      " / " +
      s.total +
      "     " +
      s.percent +
      "%     Rank " +
      s.rank +
      " of " +
      exam.results.length,
    86,
    335,
    38,
    1160,
    "#5141ca",
  );
  text("Question   /   Response   /   Key   /   Points", 86, 420);
  const cols = Math.ceil(s.rows.length / 40),
    span = 1220 / cols;
  s.rows.forEach((r, i) =>
    text(
      r.q +
        "   " +
        r.marked +
        "   " +
        r.answer +
        "   " +
        r.marks +
        "  " +
        r.status,
      86 + span * Math.floor(i / 40),
      480 + 34 * (i % 40),
      20,
      span - 12,
      r.status === "Correct" ? "#137465" : "#4e5366",
    ),
  );
  text(
    "Percentile " + s.percentile + "   •   " + new Date().toLocaleDateString(),
    86,
    1910,
  );
  return writePDF(page, "Student-report.pdf");
}
async function excel() {
  await excelLibrary();
  const book = new ExcelJS.Workbook(),
    all = rank(exam);
  function add(name, columns, rows) {
    const sheet = book.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.columns = columns.map((header, i) => ({
      header,
      width: Math.min(
        48,
        Math.max(
          15,
          header.length + 4,
          ...rows.slice(0, 300).map((row) => String(row[i]).length + 3),
        ),
      ),
    }));
    rows.forEach((row) => sheet.addRow(row));
    const first = sheet.getRow(1);
    first.font = { bold: true, color: { argb: "FFFFFFFF" } };
    first.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF5141CA" },
    };
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columns.length },
    };
    return sheet;
  }
  const changes = comparison();
  if (changes?.length)
    add(
      "Comparison",
      [
        "Roll",
        "Name",
        "Baseline · " + $("baseline").selectedOptions[0].text,
        "Current",
        "Change (pp)",
      ],
      changes,
    );
  const scores = add(
    "Scores",
    [...heads, "Distribution"],
    all.map((s) => [...detail(s), "▰".repeat(Math.round(s.percent / 5))]),
  );
  scores.addConditionalFormatting({
    ref: "G2:G" + (all.length + 1),
    rules: [
      {
        type: "colorScale",
        cfvo: [
          { type: "num", value: 0 },
          { type: "num", value: 100 },
        ],
        color: [{ argb: "FFFFDBD1" }, { argb: "FFC5F1E2" }],
      },
    ],
  });
  const graph = canvas(740, 350),
    ctx = graph.getContext("2d");
  ctx.fillStyle = "#f3f5fc";
  ctx.fillRect(0, 0, 740, 350);
  ctx.fillStyle = "#18233b";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("Score distribution", 28, 42);
  const bins = [0, 0, 0, 0, 0];
  for (const student of all)
    bins[Math.min(4, Math.floor(student.percent / 20))]++;
  bins.forEach((value, i) => {
    const w = (480 * value) / Math.max(...bins, 1),
      y = 70 + 54 * i;
    ctx.fillStyle = "#18233b";
    ctx.font = "18px sans-serif";
    ctx.fillText(
      i * 20 + (i === 4 ? "-100%" : "-<" + (i + 1) * 20 + "%"),
      28,
      y + 21,
    );
    ctx.fillText(String(value), 155 + w, y + 21);
    ctx.fillStyle = "#5141ca";
    ctx.fillRect(140, y, w, 28);
  });
  scores.addImage(
    book.addImage({ base64: graph.toDataURL("image/png"), extension: "png" }),
    { tl: { col: 10, row: 1 }, ext: { width: 555, height: 262 } },
  );
  add(
    "Sections",
    ["Roll", "Name", "Section", "Net points", "Maximum"],
    all.flatMap((s) =>
      s.sections.map((x) => [s.roll, s.name, x.label, x.earned, x.total]),
    ),
  );
  add(
    "Answers",
    [
      "Roll",
      "Set",
      "Q",
      "Detected",
      "Final",
      "Key",
      "Status",
      "Marks",
      "Original signal",
      "Ink margin (pp)",
    ],
    all.flatMap((s) =>
      s.rows.map((r, i) => [
        s.roll,
        s.set,
        r.q,
        s.detected[i].map((j) => letters[j]).join("+") || "-",
        r.marked,
        r.answer,
        r.status,
        r.marks,
        s.flags?.[i] || "",
        s.margins ? rounded(100 * s.margins[i]) : "",
      ]),
    ),
  );
  add(
    "Items",
    ["Set", ...itemHeads],
    sets.flatMap((k) => analyse(all, k).map((row) => [k, ...row])),
  );
  add(
    "Not graded",
    ["Roll", "Name"],
    exam.roster
      .filter((r) => !all.some((s) => norm(s.roll) === norm(r.roll)))
      .map((r) => [r.roll, r.name]),
  );
  const bytes = await book.xlsx.writeBuffer();
  await download(
    "Class.xlsx",
    new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
}
let cameraTimer,
  stable = 0,
  previous = null,
  waitChange = false;
function stopCamera() {
  clearInterval(cameraTimer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $("video").hidden = $("snap").hidden = true;
  $("camera").textContent = "Start camera";
  $("live").textContent = "";
}
async function capture() {
  const v = $("video");
  requireThat(v.videoWidth && !busy, "Wait for a steady picture.");
  const c = canvas(v.videoWidth, v.videoHeight);
  c.getContext("2d").drawImage(v, 0, 0);
  waitChange = true;
  stable = 0;
  photo(c);
  if (!$("continuous").checked) stopCamera();
  await read();
}
async function camera() {
  if (stream) return stopCamera();
  if(!raw&&scanIndex.some(x=>x.examId===exam.id)&&!confirm("Replace the unfinished scan saved for this exam?"))return;
  stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 2160 },
      height: { ideal: 2160 },
    },
    audio: false,
  });
  const v = $("video");
  v.srcObject = stream;
  v.hidden = $("snap").hidden = false;
  await v.play();
  $("camera").textContent = "Stop camera";
  const c = canvas(128, 96),
    ctx = c.getContext("2d", { willReadFrequently: true });
  previous = null;
  waitChange = false;
  stable = 0;
  cameraTimer = setInterval(() => {
    if (busy || readout || !v.videoWidth) return;
    ctx.drawImage(v, 0, 0, 128, 96);
    const a = ctx.getImageData(0, 0, 128, 96).data;
    let movement = 0,
      brightness = 0,
      ink = 0,
      edges = 0,
      border = 0;
    for (let i = 0; i < a.length; i += 4) {
      const v = a[i + 1],
        p = i / 4;
      brightness += v;
      if (v < 100) ink++;
      if (
        v > 165 &&
        (p % 128 === 0 || p % 128 === 127 || p < 128 || p >= 128 * 95)
      )
        border++;
      if (Math.abs(v - a[i + 5]) > 36) edges++;
      if (previous) movement += Math.abs(v - previous[i + 1]);
    }
    const size = a.length / 4;
    if (movement / size > 13) waitChange = false;
    const issue = waitChange
      ? "Change the page"
      : brightness / size < 95
        ? "Add light"
        : ink < size * 0.02 || edges < 95
          ? "Move closer and focus"
          : border > 370
            ? "Include the paper edges"
            : !previous || movement / size > 4
              ? "Hold steady"
              : "";
    stable = issue ? 0 : stable + 1;
    previous = a;
    $("live").textContent = issue || "Steady · verify all corners";
    if (stable >= 6 && $("continuous").checked && !raw) wrap(capture)();
  }, 300);
}
async function record() {
  requireThat(!readingName,"Wait for name recognition before saving.");
  requireThat(
    !busy && readout && !readout.pending.size && $("verified").checked,
    "Confirm flagged marks, layout and identity before saving.",
  );
  const s = currentRecord();
  requireThat(s.roll, "Enter or verify the roll number.");
  requireThat(!readout.set || s.set === readout.set, "Check the paper set.");
  if (
    exam.roster.length &&
    !exam.roster.some((r) => norm(r.roll) === norm(s.roll))
  )
    requireThat(
      confirm("This roll is outside the roster. Save anyway?"),
      "Check the roll.",
    );
  const expected = exam.roster.find((x) => norm(x.roll) === norm(s.roll));
  if (expected && norm(expected.name) !== norm(s.name)) {
    requireThat(
      confirm(
        "This name differs from the roster entry for " +
          s.roll +
          ". Save with this name?",
      ),
      "Check student identity.",
    );
  }
  const bytes = raw
    .getContext("2d")
    .getImageData(0, 0, raw.width, raw.height).data;
  s.photo = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  ).join(".");
  requireThat(
    !exam.results.some((x) => x.photo === s.photo),
    "This photo already has a result.",
  );
  requireThat(
    !exam.results.some((x) => norm(x.roll) === norm(s.roll)),
    "This roll already has a result.",
  );
  requireThat(
    readout &&
      raw &&
      s.timestamp &&
      val("student") === s.name &&
      val("roll") === s.roll &&
      val("set") === s.set &&
      $("verified").checked &&
      !readout.pending.size,
    "The review changed. Verify it before saving.",
  );
  const next = { ...exam, results: [...exam.results, s] };
  cancelScanSave();
  const remainder=queue.length?[{examId:exam.id,updated:Date.now(),rules:StudioTransfer.fingerprint(next),raw:null,aligned:null,readout:null,manual:[],student:"",roll:"",set:"A",queue:queue.slice()}]:[];
  await saveExam(next,{clearScans:[exam.id],scans:remainder,scanExpected:{[exam.id]:scanIndex.find(x=>x.examId===exam.id)?.revision||0}});
  clearScan();
  say("Saved " + s.roll + " · " + exam.results.length + " graded.");
  if (queue.length) await nextPhoto();
}
function storageInfoReminder() {
  const last = Number(localStorage.getItem("omr.studio.backup") || 0);
  if (
    db.exams.some((x) => x.results.length && x.updated > last) &&
    Date.now() - last >= 7 * 86400000
  )
    say("Unsaved backup changes. Export your records from Backup.");
}
async function restore() {
  const f = $("restore").files[0];
  if (!f) return;
  requireThat(f.size <=64*1048576, "Choose a backup below 64 MB.");
  const b = JSON.parse(await f.text());
  requireThat(
    b.version === 1 && Array.isArray(b.exams) && b.exams.length,
    "Choose a Studio backup.",
  );
  const staged = db.exams.slice();
  for (const incoming of b.exams) {
    requireThat(/^[0-9a-f]{16}$/.test(incoming.id), "Invalid exam ID.");
    validate(incoming);
    const existing = staged.find((x) => x.id === incoming.id);
    if (!existing) {
      staged.push(incoming);
      continue;
    }
    const config = (x) =>
      JSON.stringify([
        x.keys,
        x.sections,
        x.bonus,
        x.cancel,
        x.counts,
        x.layout,
        x.digits,
        x.paper,
      ]);
    requireThat(
      config(existing) === config(incoming),
      "Exam rules conflict. No data changed.",
    );
    const merged = {
      ...existing,
      updated: Date.now(),
      results: existing.results.slice(),
      roster: existing.roster.slice(),
    };
    for (const field of ["results", "roster"])
      for (const row of incoming[field]) {
        const previous = merged[field].find(
          (x) => norm(x.roll) === norm(row.roll),
        );
        requireThat(
          !previous || JSON.stringify(previous) === JSON.stringify(row),
          "Conflicting record for " + row.roll + ". No data changed.",
        );
        if (!previous) merged[field].push(row);
      }
    staged[staged.indexOf(existing)] = validate(merged);
  }
  if (!confirm("Merge " + b.exams.length + " exams into the local library?"))
    return;
  await persist({ ...db, exams: staged });
  loadExam(staged.find((x) => x.id === exam.id) || staged[0]);
  storageInfo();
  say("Imported without overwriting conflicting results.");
}
let legacyExams = [], selectedLegacy = null;
function workspaceRequest(action, extra = {}) {
  const value={id:uid(),workspace:{action,...extra}};
  if(android)parent.postMessage(value,location.origin);
  else if(!offline)tell("setComponentValue",{value,dataType:"json"});
}
function setWorkspace(data) {
  legacyExams=Array.isArray(data?.exams)?data.exams:[];
  $("classicTools").hidden=!(android || data?.classicTools);
  if(!$("home").hidden)renderWorkspace();
  if(selectedLegacy && !$("legacy").hidden){
    const next=legacyExams.find(x=>x.id===selectedLegacy.id);
    if(next)showLegacy(next);else {selectedLegacy=null;view("home");}
  }
}
function leaveWorkspaceExam() {
  requireThat(!storageSaving && !recording && !busy && !readingName,"Wait for saving or reading to finish first.");
  requireThat(!dirty,"Save your exam edits before switching exams.");
  if(raw||queue.length){canLeaveScan();if(!confirm("Keep this unfinished scan on this device and leave it for later?"))return false;}
  stopCamera();queue=[];clearScan();return true;
}
function openWorkspaceExam(id,target="setup") {
  if(!leaveWorkspaceExam())return;
  const saved=db.exams.find(x=>x.id===id);requireThat(saved,"Refresh the exam library.");
  loadExam(saved);view(target);
}
function showLegacy(x) {
  selectedLegacy=x;
  $("legacyName").textContent=x.name;
  $("legacyInfo").textContent=x.questions+" questions · "+x.records.length+" original results"+(x.session?" · this web session":" · saved on this device");
  $("legacyWork").textContent=[x.queued?"An ungraded photo is waiting.":"",x.drafts?x.drafts+" sheets have unconfirmed edits.":""].filter(Boolean).join(" ");
  $("legacyBackup").hidden=!!x.session;
  table("legacyRecords",["Student / file","Roll","Score","Total","%","Review","Original record"],x.records.map(r=>{
    const b=el("button","Open");b.onclick=wrap(()=>workspaceRequest("openClassic",{examId:x.id,target:"results",recordId:r.id}));
    return [r.name||"Sheet "+r.id,r.roll||"",r.score??"—",r.total??"—",r.percent??"—",r.review?"Check":"",b];
  }));
}
function renderWorkspace() {
  const entries=workspaceEntries(db.exams,legacyExams,$("examSearch").value);
  $("workspaceSummary").textContent=entries.length+" exams · "+entries.reduce((n,x)=>n+x.count,0)+" results";
  const cards=entries.map(x=>{
    const card=el("article","");card.className="exam-entry";card.dataset.source=x.source;card.dataset.exam=x.id;
    const controls=el("div","");controls.className="line";
    card.append(el("small",x.detail),el("h3",x.name),el("p",x.questions+" questions · "+x.count+" results"));
    if(x.queued || x.drafts)card.append(el("p",[x.queued?"Ungraded photo":"",x.drafts?x.drafts+" drafts":""].filter(Boolean).join(" · ")));
    for(const [target,label] of [["setup","Exam"],["scan","Scan"],["results","Reports"]]){
      const b=el("button",label);b.dataset.target=target;
      b.onclick=wrap(()=>{
        if(x.source==="studio")return openWorkspaceExam(x.id,target);
        if(!leaveWorkspaceExam())return;
        const original=legacyExams.find(e=>e.id===x.id);requireThat(original,"Refresh the library.");
        if(target==="scan")workspaceRequest("openClassic",{examId:x.id,target:"scan"});
        else {view("legacy");showLegacy(original);}
      });controls.append(b);
    }
    if(x.source==="studio"&&scanIndex.some(s=>s.examId===x.id)){const resume=el("button","Resume saved scan");resume.dataset.resume=x.id;resume.onclick=wrap(()=>resumeScan(x.id));card.append(resume);}
    controls.querySelectorAll("button").forEach(b=>b.setAttribute("aria-label",b.textContent+": "+x.name+" ("+x.source+")"));
    card.append(controls);return card;
  });
  $("examCards").replaceChildren(...(cards.length?cards:[el("p","No exams match your search.")]));height();
}
async function readTeacherKey(file) {
  requireThat(!busy && !readingName && !dirty,"Save edits and finish reading before scanning a teacher key.");
  if((raw || queue.length) && !confirm("Discard the open student scan and queued photos?"))return;
  stopCamera();queue=[];clearScan();busy=true;$("teacherPhoto").disabled=true;
  try{
    await waitForEngine();
    const source=await fileImage(file),scale=Math.min(1,2200/Math.max(source.width,source.height));
    const c=canvas(Math.round(source.width*scale),Math.round(source.height*scale));c.getContext("2d").drawImage(source,0,0,c.width,c.height);
    const job={mode:"teacher",id:uid(),workspaceKey:true,width:c.width,height:c.height};
    requestId=job.id;requestKind="teacher";say("Reading the teacher key. Check every answer before saving…");
    clearTimeout(timer);timer=setTimeout(()=>{busy=false;requestId=null;requestKind=null;$("teacherPhoto").disabled=false;say("Key scan timed out. Try a smaller image.",true);},120000);
    if(android || offline){job.pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data.buffer;if(offline)window.studioWorker.postMessage(job,[job.pixels]);else parent.postMessage(job,location.origin,[job.pixels]);}
    else {job.image=c.toDataURL("image/jpeg",.98).split(",")[1];tell("setComponentValue",{value:job,dataType:"json"});}
    c.width=0;
  }catch(error){busy=false;requestId=null;requestKind=null;clearTimeout(timer);$("teacherPhoto").disabled=false;$("teacherPhoto").value="";throw error;}
}
function receiveTeacherKey(data) {
  requireThat(Array.isArray(data.answers)&&data.answers.length>=1&&data.answers.length<=200&&Array.isArray(data.counts)&&data.counts.length===data.answers.length,"Invalid teacher-key reading.");
  requireThat(data.counts.every((n,i)=>Number.isInteger(n)&&n>=2&&n<=10&&(data.answers[i]===null||(Number.isInteger(data.answers[i])&&data.answers[i]>=0&&data.answers[i]<n))),"Check the teacher-key layout.");
  requireThat(Array.isArray(data.grids)&&data.grids.every(n=>Number.isInteger(n)&&n>0)&&data.grids.reduce((a,b)=>a+b,0)===data.answers.length,"Invalid teacher-key column lengths.");
  const x=blank();x.name="Scanned teacher key";x.keys.A=data.answers.map(a=>a===null?"?":letters[a]).join("");
  x.counts=data.counts;x.options=Math.max(...x.counts);x.sections=[{label:"All",last:x.keys.A.length,points:1,penalty:0}];
  x.layout={grids:data.grids,corners:null};
  // Draft only: ambiguous answers stay visible and validation blocks saving them.
  loadExam(x);view("setup");dirty=true;
  const missing=data.answers.flatMap((a,i)=>a===null?[i+1]:[]);
  say(missing.length?"Replace ? at questions "+missing.join(", ")+". Verify every key answer before saving.":"Teacher key read. Verify every answer and the scoring rules, then save the draft.");
}
async function init() {
  initStorageUI();initFrontend();
  click("retryEngine",()=>{if(android)workspaceRequest("restartEngine");else if(offline)startOfflineEngine();});
  $("examSearch").oninput=renderWorkspace;
  click("workspaceNew",()=>{if(!leaveWorkspaceExam())return;view("setup");$("new").click();});
  click("workspacePractice",()=>{if(!leaveWorkspaceExam())return;loadExam(blank());view("setup");dirty=true;say("Practice draft. Save before scanning.");});
  click("classicTools",()=>{if(leaveWorkspaceExam())workspaceRequest("openClassic",{target:"setup"});});
  click("legacyBack",()=>view("home"));
  for(const [id,target] of [["legacyGrade","scan"],["legacyKey","setup"],["legacyBackup","data"]])click(id,()=>workspaceRequest("openClassic",{examId:selectedLegacy.id,target}));
  $("teacherPhoto").onchange=wrap(()=>readTeacherKey($("teacherPhoto").files[0]));
  for (const k of sets) {
    const label = el("label", "Set " + k),
      a = el("textarea", "");
    a.id = "key" + k;
    a.spellcheck = false;
    a.maxLength = 800;
    label.append(a);
    $("keys").append(label);
  }
  document
    .querySelectorAll("nav button")
    .forEach((b) => (b.onclick = wrap(() => view(b.dataset.view))));
  $("setup").oninput = (e) => {
    if (!["library","teacherPhoto"].includes(e.target.id)) dirty = true;
  };
  $("library").onchange = () => {
    if (dirty) {if(!confirm("Discard unsaved changes?"))return fillLibrary();dirty=false;}
    const next=db.exams.find((x) => x.id === val("library"));
    if(!leaveWorkspaceExam())return fillLibrary();
    loadExam(next);
    say("");
  };
  click("new", () => {
    requireThat(!dirty, "Save your changes first.");
    const x = blank();
    x.name = "Exam " + (db.exams.length + 1);
    x.keys.A = "";
    x.sections = [];
    loadExam(x);
    dirty = true;
    $("name").focus();
  });
  $("liveSync").checked = localStorage.getItem("omr.sync") === "true";
  $("liveSync").onchange = () =>
    localStorage.setItem("omr.sync", String($("liveSync").checked));
  async function changedLibrary(){
    if(!storageReady)return;
    const saved=await studioStore.load();if(!saved||saved.revision===lastHash)return;
    if(dirty||raw||busy||recording||storageSaving||stream||queue.length||!$("design").hidden||!$("liveSync").checked){say("Library changed in another tab. Reload before saving.",true);return;}
    const next=checkedLibrary(JSON.parse(saved.json));db=next;lastHash=saved.revision;await refreshScanIndex();
    loadExam(db.exams.find(x=>x.id===exam.id)||db.exams[0]);if(!$("results").hidden)reports();say("Updated from another tab.");
  }
  window.addEventListener("storage",e=>{if(e.key===storageKey)wrap(changedLibrary)();});
  if(storageChannel)storageChannel.onmessage=()=>wrap(changedLibrary)();
  $("baseline").onchange = comparison;
  click("discardExamEdits",()=>{
    requireThat(!busy,"Wait for the scan to finish.");
    if(dirty && !confirm("Discard unsaved exam edits? Saved keys and results will stay unchanged."))return;
    loadExam(db.exams.find(x=>x.id===exam.id)||db.exams.find(x=>x.id===db.active)||db.exams[0]);view("home");
  });
  click("classic", importClassic);
  click("clone", () =>
    beginExam({
      ...exam,
      id: uid(),
      name: exam.name + " copy",
      results: [],
      roster: [],
      layout: null,
    }),
  );
  click("saveDesign", async () => {
    design();
    requireThat(!$("print").disabled, "Check your design.");
    const f = formSettings();
    requireThat(
      !(exam.layout || exam.results.length) ||
        ["paper", "columns", "digits", "options"].every(
          (k) => exam[k] === f[k],
        ),
      "Reuse this design in a new exam to change its layout.",
    );
    await saveExam({ ...exam, ...f });
    say("Design saved. Choose Reuse design and rules to start another exam.");
  });
  click("clearLogo", () => {
    logo = null;
    $("logo").value = "";
    design();
  });
  click("recover", recover);
  click("purge", async () => {
    if (confirm("Clear all local recovery copies?")) {
      await versions("clear");
      await listVersions();
    }
  });
  click("save", saveForm);
  click("saveRoster", saveForm);
  click("forget", async () => {
    requireThat(!dirty, "Save your edits first.");
    if (confirm("Reset the saved area, column lengths and option counts?")) {
      await saveExam({ ...exam, layout: null, counts: [] });
      loadExam(exam);
    }
  });
  $("rosterFile").onchange = wrap(importRoster);
  $("design").oninput = design;
  $("logo").onchange = wrap(async () => {
    const source = await fileImage($("logo").files[0]);
    const small = canvas(96, 96);
    small.getContext("2d").drawImage(source, 0, 0, 96, 96);
    logo = await bitmap(small.toDataURL("image/png"));
    design();
  });
  click("preview", design);
  click("print", async () => {
    design();
    requireThat(!$("print").disabled, "Check the design.");
    const f = formSettings();
    if (exam.layout)
      requireThat(
        exam.layout.grids.join() === $("sheet").grids.join() &&
          !exam.layout.corners,
        "Reset the saved layout to change the form.",
      );
    const counts = exam.counts.length
      ? exam.counts
      : Array(exam.keys.A.length).fill(f.options);
    requireThat(
      !exam.results.length ||
        (exam.digits === f.digits && exam.paper === f.paper),
      "Create a new exam to change the paper format after grading.",
    );
    await saveExam({
      ...exam,
      ...f,
      counts,
      layout: { grids: $("sheet").grids, corners: null },
    });
    $("counts").value = counts.join(", ");
    $("forget").hidden = false;
    $("template").textContent =
      "Saved print layout · " + exam.layout.grids.join(" + ");
    await writePDF($("sheet"), "Answer-sheet.pdf");
  });
  $("photos").onchange = wrap(async () => {
    requireThat(!busy, "Wait for grading.");
    if ((raw||scanIndex.some(x=>x.examId===exam.id)) && !confirm("Replace the unfinished scan saved for this exam?")) return;
    queue = Array.from($("photos").files);
    stopCamera();
    await nextPhoto();
  });
  click("next", async () => {
    if (raw && !confirm("Skip this photo without saving?")) return;
    clearScan();
    await nextPhoto();
  });
  click("camera", camera);
  click("snap", capture);
  click("rotate", () => {
    requireThat(!busy, "Reading…");
    const c = canvas(raw.height, raw.width),
      ctx = c.getContext("2d");
    ctx.translate(c.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(raw, 0, 0);
    raw = c;
    resetNameRead();
    manual = [];
    calibrating = false;
    showRaw();
  });
  click("corners", () => {
    requireThat(!busy, "Reading…");
    manual = [];
    calibrating = true;
    showRaw();
    drawCorners();
  });
  click("reset", () => {
    requireThat(!busy, "Reading…");
    manual = [];
    calibrating = false;
    showRaw();
  });
  click("nameArea", () => {
    requireThat(raw && !busy && !readingName,"Choose a photo and wait for reading to finish.");
    resetNameRead(); selectingName=true; calibrating=false;
    copyTo($("original"),raw);
    $("nameStatus").textContent=val("nameMode")==="bubbles"
      ? "Tap the centre of A in the first column, then Z in the last column."
      : "Tap the top left and bottom right of the name line, excluding labels.";
    $("original").scrollIntoView({block:"center"});
  });
  click("nameRead", readCandidateName);
  click("nameCancel", () => {
    nameGeneration++;nameRuntime?.cancelNameReading();
    readingName=false;$("nameRead").disabled=false;$("nameCancel").hidden=true;
    $("verified").checked=false;
    $("nameStatus").textContent="Name reading cancelled. You can enter the name manually.";
  });
  $("nameMode").onchange=resetNameRead;
  $("original").onclick = (e) => {
    if(selectingName) {
      namePoints.push(point(e));
      if(namePoints.length===2) { selectingName=false; $("nameStatus").textContent="Area selected. Choose Read selected name."; }
      return;
    }
    if (calibrating) {
      manual.push(point(e));saveScanSoon();
      drawCorners();
      if (manual.length === 4) calibrating = false;
    }
  };
  click("read", read);
  $("roll").oninput = () => {
    identity();saveScanSoon();
    $("verified").checked = false;
  };
  $("student").oninput = () => {$("verified").checked=false;saveScanSoon();};
  $("set").onchange = () => {
    $("verified").checked = false;
    if (readout) renderPicks();
  };
  click("learn", async () => {
    requireThat(
      readout && $("verified").checked,
      "Check the layout and tick the verification box first.",
    );
    if (
      !confirm(
        "Require the same column lengths, option counts and selected corners on future scans?",
      )
    )
      return;
    await saveExam({
      ...exam,
      counts: readout.counts,
      layout: {
        grids: readout.grids,
        corners: manual.length ? manual.map((p) => p.slice()) : null,
      },
    });
    $("counts").value = exam.counts.join(", ");
    $("forget").hidden = false;
    $("template").textContent =
      "Saved layout · " + exam.layout.grids.join(" + ");
    say("Saved. Check alignment before each scan.");
  });
  $("light").onchange = renderPicks;
  $("contrast").onchange = () => {
    $("marked").style.filter = $("contrast").checked
      ? "contrast(1.5) grayscale(1)"
      : "none";
  };
  click("overlay", () => {
    overlay = !overlay;
    $("overlay").textContent = overlay ? "Hide marks" : "Show marks";
    renderPicks();
  });
  click("flag", () => {
    const row = $("answers").querySelector(".flagged");
    if (row) row.scrollIntoView({ block: "center" });
  });
  $("marked").onclick = (e) => {
    const [u, v] = point(e);
    let best = Infinity,
      hit;
    readout.rows.forEach((q, i) =>
      q.centres.forEach(([x, y], j) => {
        const dx = (u - x) * aligned.width,
          dy = (v - y) * aligned.height,
          d = Math.hypot(dx, dy);
        if (d < best) {
          best = d;
          hit = [i, j];
        }
      }),
    );
    if (hit && best < Math.min(aligned.width, aligned.height) * 0.03) {
      toggle(...hit);
      $("answers").children[hit[0]].scrollIntoView({ block: "center" });
    }
  };
  click("record", async () => {
    if ($("record").disabled) return;
    $("record").disabled = true;recording=true;$("workspaceContent").inert=true;say("Saving the verified result…");
    try {
      await flushScan();
      await record();
    } finally {
      recording=false;$("workspaceContent").inert=false;
      if (readout) renderPicks();
    }
  });
  click("excel", excel);
  $("group").onchange = reports;
  $("history").oninput = historyReport;
  click("backup", async () => {
    await download(
      "Studio.json",
      new Blob(
        [
          JSON.stringify(
            $("incremental").checked
              ? { ...db, active: exam.id, exams: [exam] }
              : db,
          ),
        ],
        { type: "application/json" },
      ),
    );
    if (!$("incremental").checked)
      localStorage.setItem("omr.studio.backup", String(Date.now()));
    storageInfo();
  });
  $("restore").onchange = wrap(restore);
  click("remove", async () => {
    if (
      !confirm(
        "Remove this exam and clear all automatic recovery copies for privacy? Exam · " +
          exam.name +
          " and " +
          exam.results.length +
          " results?",
      )
    )
      return;
    const exams = db.exams.filter((x) => x.id !== exam.id);
    if (!exams.length) exams.push(blank());
    await persist({ ...db, active: exams[0].id, exams }, false,{purgeRecovery:true});
    const cleared = true;
    loadExam(exams[0]);
    view("setup");
    if (!cleared) say("Could not clear recovery copies. Clear manually.", true);
  });
  click("exit", () => {
    stopCamera();
    parent.postMessage({ closeStudio: true }, location.origin);
  });
  $("exit").hidden = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopCamera();
  });
  function theme(on) {
    frontendTheme(on);
    document.body.classList.toggle("dark", on);
    $("theme").textContent = on ? "Light" : "Dark";
  }
  window.applyTheme=theme;
  click("theme", () => {
    const on = !document.body.classList.contains("dark");
    theme(on);
    localStorage.setItem("studio.dark", String(on));
  });
  if (!android && !offline) {
    tell("componentReady", { apiVersion: 1 });
    new ResizeObserver(height).observe(document.body);
  }
  const themePreference=localStorage.getItem("studio.dark");
  theme(themePreference===null?matchMedia("(prefers-color-scheme: dark)").matches:themePreference==="true");
  await studioStore.open();
  const stored=await studioStore.load();lastHash=stored?.revision||0;storageReady=true;
  const oldJSON=stored?.json||localStorage.getItem(storageKey);
  if (oldJSON) {
    try {
      db = checkedLibrary(JSON.parse(oldJSON));

    } catch {
      recovering = true;
      document
        .querySelectorAll("nav button")
        .forEach((b) => (b.disabled = true));
      view("data");
      for (const id of ["backup", "remove", "purge", "liveSync"])
        $(id).disabled = true;
      $("recover").onclick = wrap(async () => {
        const item = (await versions("list")).find(
          (x) => String(x.time) === val("versions"),
        );
        requireThat(item, "Choose a recovery copy.");
        await restoreLibrary(JSON.parse(item.json));
      });
      $("recover").textContent = "Restore library";
      $("restore").onchange = wrap(async () => {
        const file = $("restore").files[0];
        requireThat(
          file && file.size <=64*1048576,
          "Choose a Studio backup below 64 MB.",
        );
        await restoreLibrary(JSON.parse(await file.text()));
      });
      say(
        "Library unreadable. Choose a recovery copy or import a backup.",
        true,
      );
      return;
    }
  }
  if(!stored&&db.exams.length)await persist(db);
  if (!db.exams.length) await saveExam(blank());
  await refreshScanIndex();storageStatus("Saved on this device");
  loadExam(db.exams.find((x) => x.id === db.active) || db.exams[0]);
  view("home");
  if(android)workspaceRequest("ready");
  storageInfoReminder();
  studioGuide=OMRGuide.create({navigate:view,notify:say,resize:height,
    canStart:()=>guideWorkspaceActive&&storageReady&&!recovering&&!dirty&&!busy&&!readingName&&!storageSaving&&!recording&&!raw&&!queue.length&&!stream});
  $("appGuide").onclick=()=>studioGuide.start();
  studioGuide.maybeStart();
}
function setEngineState(state) {
  engineReadiness(state);
  const failed=state==="failed",ready=state==="ready";
  if(!ready){clearTimeout(timer);requestId=null;requestKind=null;busy=false;}
  $("read").disabled=!ready || busy;$("teacherPhoto").disabled=!ready || busy;
  $("retryEngine").hidden=ready;$("retryEngine").disabled=!failed;
  if(failed)say("The offline engine stopped. Restart it and read the photo again. Saved results are unchanged.",true);
  else if(!busy && !dirty && !recovering)say(ready?"Offline engine ready.":"Starting the offline engine…");
}
function startOfflineEngine(){
  window.studioWorker?.terminate();setEngineState("starting");
  const w = (window.studioWorker = new Worker("worker.js"));
  w.onmessage = wrap(async ({ data }) => {
    if(w!==window.studioWorker)return;
    if(data.ready){setEngineState("ready");return;}
    if(data.failed){w.terminate();setEngineState("failed");return;}
    await receive({ ...data, id: data.studioId });
  });
  w.onerror=()=>{if(w===window.studioWorker){w.terminate();setEngineState("failed");}};
}
if (offline) startOfflineEngine();
wrap(async()=>{try{await init();}catch(error){recovering=true;storageReady=false;storageStatus("Local storage unavailable. Reload to retry; saved data has not been cleared.",true);throw error;}})();
