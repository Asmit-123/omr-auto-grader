"use strict";
const sets = ["A", "B", "C", "D"],
  letters = "ABCDEFGHIJ";
function requireThat(test, message) {
  if (!test) throw new Error(message);
}
function list(text) {
  return text.trim()
    ? text
        .trim()
        .split(/[,\s]+/)
        .map(Number)
    : [];
}
function validate(exam) {
  requireThat(
    (exam.instructions == null ||
      (typeof exam.instructions === "string" &&
        exam.instructions.length <= 90)) &&
      (exam.badge == null ||
        (typeof exam.badge === "string" &&
          exam.badge.length <= 80000 &&
          /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(exam.badge))),
    "Invalid sheet header.",
  );
  const n = exam.keys.A.length;
  requireThat(
    exam.name.trim() && n >= 1 && n <= 200,
    "Name the exam and enter between 1 and 200 answers in set A.",
  );
  for (const set of sets) {
    const key = exam.keys[set];
    requireThat(
      typeof key === "string" &&
        (!key || (key.length === n && /^[A-J]+$/.test(key))),
      "Check the length and letters in set " + set,
    );
  }
  const counts = exam.counts;
  requireThat(
    Array.isArray(counts) &&
      (!counts.length ||
        (counts.length === n &&
          counts.every((c) => Number.isInteger(c) && c >= 2 && c <= 10))),
    "Enter one option count from 2 to 10 for each question.",
  );
  if (exam.layout) {
    requireThat(
      counts.length === n &&
        exam.layout.grids.every((g) => Number.isInteger(g) && g > 0) &&
        exam.layout.grids.reduce((a, b) => a + b, 0) === n,
      "The saved layout differs. Reset it before changing the exam length.",
    );
    requireThat(
      !exam.layout.corners ||
        (exam.layout.corners.length === 4 &&
          exam.layout.corners.every(
            (p) =>
              p.length === 2 &&
              p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
          )),
      "Invalid saved calibration.",
    );
  }
  for (const set of sets)
    if (exam.keys[set] && counts.length) checkKey(exam.keys[set], counts);
  let end = 0;
  for (const section of exam.sections) {
    const { label, last, points, penalty } = section;
    requireThat(
      typeof label === "string" &&
        label &&
        Number.isInteger(last) &&
        last > end &&
        last <= n &&
        points > 0 &&
        points <= 100 &&
        penalty >= 0 &&
        penalty <= 100 &&
        [points, penalty].every(Number.isFinite),
      "Check each section name, increasing end question, points and penalty.",
    );
    end = last;
  }
  requireThat(end === n, "The last section must end at question " + n);
  for (const v of [exam.bonus, exam.cancel]) {
    requireThat(
      Array.isArray(v) &&
        v.every((i) => Number.isInteger(i) && i >= 1 && i <= n) &&
        new Set(v).size === v.length,
      "Check bonus and cancelled question numbers.",
    );
  }
  requireThat(
    exam.cancel.length < n && !exam.bonus.some((i) => exam.cancel.includes(i)),
    "Leave an active question and avoid overlapping bonus and cancelled numbers.",
  );
  requireThat(
    Array.isArray(exam.roster) &&
      exam.roster.every(
        (x) =>
          typeof x.roll === "string" &&
          x.roll.trim() &&
          typeof x.name === "string",
      ) &&
      new Set(exam.roster.map((x) => norm(x.roll))).size === exam.roster.length,
    "Check missing or duplicate roster rolls.",
  );
  const seen = new Set(),
    photos = new Set();
  requireThat(
    Array.isArray(exam.results) &&
      typeof exam.id === "string" &&
      /^[0-9a-f]{16}$/.test(exam.id) &&
      ["A4", "Letter"].includes(exam.paper) &&
      typeof exam.school === "string" &&
      Number.isInteger(exam.digits) &&
      exam.digits >= 0 &&
      exam.digits <= 6,
    "Invalid Studio exam settings.",
  );
  for (const r of exam.results) {
    requireThat(
      sets.includes(r.set) &&
        exam.keys[r.set] &&
        r.picks.length === n &&
        r.detected.length === n &&
        r.counts.length === n &&
        r.counts.every((c) => Number.isInteger(c) && c >= 2 && c <= 10) &&
        typeof r.name === "string" &&
        typeof r.roll === "string" &&
        norm(r.roll) &&
        !seen.has(norm(r.roll)),
      "Invalid or duplicate student, or a saved result uses a removed set.",
    );
    requireThat(
      (!r.flags ||
        (Array.isArray(r.flags) &&
          r.flags.length === n &&
          r.flags.every((v) => typeof v === "string"))) &&
        (!r.margins ||
          (Array.isArray(r.margins) &&
            r.margins.length === n &&
            r.margins.every((v) => Number.isFinite(v) && v >= 0 && v <= 1))),
      "Invalid saved confidence values.",
    );
    seen.add(norm(r.roll));
    if (r.photo) {
      requireThat(!photos.has(r.photo), "Duplicate photo in saved results.");
      photos.add(r.photo);
    }
    checkKey(exam.keys[r.set], r.counts);
    if (counts.length)
      requireThat(
        counts.every((c, i) => c === r.counts[i]),
        "Saved responses have a different layout. Create a new exam.",
      );
    for (const arr of [r.picks, r.detected])
      requireThat(
        arr.every(
          (a, i) =>
            Array.isArray(a) &&
            a.every((k) => Number.isInteger(k) && k >= 0 && k < r.counts[i]) &&
            a.length === new Set(a).size,
        ),
        "Invalid saved answers.",
      );
  }
  return exam;
}
function checkKey(key, counts) {
  requireThat(
    key.length === counts.length,
    "Answer key length differs from the sheet.",
  );
  counts.forEach((c, i) =>
    requireThat(
      letters.indexOf(key[i]) >= 0 && letters.indexOf(key[i]) < c,
      "Check the key and layout at question " + (i + 1),
    ),
  );
}
function parseRoster(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  text = text.replace(/^\uFEFF/u, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else if (quoted || !field.trim()) quoted = !quoted;
      else throw Error("Check quotes in the roster CSV.");
    } else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(field.trim()); field = "";
      if (c !== ',') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else field += c;
  }
  requireThat(!quoted, "Close the quoted field in the roster CSV.");
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows.map((cells) => {
    requireThat(cells.length >= 2 && cells[0], "Each roster row needs Roll,Name.");
    return { roll: cells[0], name: cells.slice(1).join(",").trim() };
  });
}
function norm(s) {
  return s.normalize("NFKC").trim().replace(/\s+/gu, " ").toUpperCase();
}
const rounded = (x) => Math.round(x * 1e6) / 1e6;
function grade(exam, r) {
  const key = exam.keys[r.set];
  checkKey(key, r.counts);
  let total = 0,
    raw = 0;
  const sections = exam.sections.map((s) => ({ ...s, earned: 0, total: 0 }));
  const rows = r.picks.map((a, i) => {
    const q = i + 1,
      s = sections.find((x) => q <= x.last);
    const status = exam.cancel.includes(q)
      ? "Cancelled"
      : exam.bonus.includes(q)
        ? "Bonus"
        : !a.length
          ? "Blank"
          : a.length > 1
            ? "Multiple"
            : letters[a[0]] === key[i]
              ? "Correct"
              : "Wrong";
    const max = status === "Cancelled" ? 0 : s.points;
    const marks = ["Bonus", "Correct"].includes(status)
      ? max
      : ["Blank", "Cancelled"].includes(status)
        ? 0
        : -s.penalty;
    s.earned = rounded(s.earned + marks);
    s.total = rounded(s.total + max);
    total += max;
    raw += marks;
    return {
      q,
      answer: key[i],
      marked: a.map((k) => letters[k]).join("+") || "-",
      marks,
      status,
      section: s.label,
    };
  });
  const score = rounded(Math.max(0, raw));
  total = rounded(total);
  return {
    rows,
    score,
    total,
    sections,
    percent: Math.round((1000 * score) / total) / 10,
  };
}
function rank(exam) {
  const students = exam.results
    .map((r) => ({ ...r, ...grade(exam, r) }))
    .sort((a, b) => b.score - a.score);
  students.forEach((s, i) => {
    s.rank =
      i && s.score === students[i - 1].score ? students[i - 1].rank : i + 1;
    s.percentile =
      Math.round(
        (1000 * students.filter((t) => t.score <= s.score).length) /
          students.length,
      ) / 10;
  });
  return students;
}
function analyse(ranked, set) {
  const group = ranked.filter((s) => s.set === set);
  if (!group.length) return [];
  return group[0].rows.map((row, i) => {
    const distractors = new Map();
    for (const s of group)
      if (s.rows[i].status === "Wrong") {
        let m = s.rows[i].marked;
        distractors.set(m, (distractors.get(m) || 0) + 1);
      }
    const success = (arr) =>
      arr.filter((s) => s.rows[i].status === "Correct").length / arr.length;
    const third = Math.floor(group.length / 3),
      skip = ["Bonus", "Cancelled"].includes(row.status);
    return [
      i + 1,
      row.answer,
      skip ? row.status : Math.round((1 - success(group)) * 100) + "%",
      skip || third < 2
        ? "—"
        : rounded(
            success(group.slice(0, third)) - success(group.slice(-third)),
          ),
      [...distractors].sort((a, b) => b[1] - a[1])[0]?.[0] || "—",
    ];
  });
}
if (typeof module !== "undefined")
  module.exports = { validate, grade, rank, analyse, parseRoster, norm };
