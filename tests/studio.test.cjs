const test = require("node:test");
const assert = require("node:assert/strict");
const {
  grade,
  rank,
  analyse,
  validate,
} = require("../omr_grader/camera/studio/rules.js");
function student(roll = "01", set = "A") {
  const picks = [[0], [1], [], [0, 1], [2], [0]];
  return {
    roll,
    name: "Person",
    picks,
    detected: structuredClone(picks),
    set,
    counts: [2, 3, 4, 4, 3, 2],
  };
}
function exam() {
  return {
    name: "Paper",
    id: "0123456789abcdef",
    school: "",
    paper: "A4",
    digits: 2,
    counts: [],
    keys: { A: "ABCCCB", B: "BACCCB", C: "", D: "" },
    sections: [
      { label: "First", last: 3, points: 2, penalty: 0.5 },
      { label: "Second", last: 6, points: 1, penalty: 0.25 },
    ],
    bonus: [3],
    cancel: [6],
    roster: [],
    results: [student(), student("02", "B")],
  };
}
test("scoring respects variant, blank bonus, cancellation, double marks and section penalties", () => {
  const e = validate(exam()),
    [a, b] = rank(e);
  assert.deepEqual(
    a.rows.map((r) => r.status),
    ["Correct", "Correct", "Bonus", "Multiple", "Correct", "Cancelled"],
  );
  assert.equal(a.total, 8);
  assert.equal(a.score, 6.75);
  assert.equal(b.score, 1.75);
  assert.deepEqual(
    a.sections.map((s) => s.earned),
    [6, 0.75],
  );
  assert.equal(b.percentile, 50);
  assert.equal(analyse([a, b], "A")[2][2], "Bonus");
});
test("key corrections recompute results without modifying original responses", () => {
  const e = exam(),
    before = JSON.stringify(e.results);
  e.keys.A = e.keys.B;
  const regraded = rank(validate(e));
  assert.equal(regraded[0].score, 1.75);
  assert.equal(regraded[1].rank, 1);
  assert.equal(JSON.stringify(e.results), before);
});
test("invalid template, duplicate roll, missing key, invalid picks and overlapping rules fail closed", () => {
  for (const mutate of [
    (e) => (e.counts = [4]),
    (e) => (e.results[0].roll = "02"),
    (e) => (e.keys.A = ""),
    (e) => (e.keys.A = "JBCCCB"),
    (e) => (e.results[0].picks[0] = [2]),
    (e) => (e.cancel = [3]),
    (e) => (e.sections[0].penalty = -1),
    (e) => (e.sections[0].last = 6),
    (e) => (e.layout = { grids: [4] }),
    (e) => e.results.forEach((s) => (s.photo = "duplicate")),
  ]) {
    const e = exam();
    mutate(e);
    assert.throws(() => validate(e));
  }
});
test("wrong answers never produce negative totals; blanks have no penalty", () => {
  const e = exam(),
    s = student();
  e.bonus = [];
  s.picks = [[1], [0], [], [], [], []];
  const result = grade(e, s);
  assert.equal(result.score, 0);
  assert.equal(result.rows[2].marks, 0);
});
test("default marking matches independent scoring across sizes and mixed answer counts", () => {
  for (let n = 1; n <= 200; n++) {
    const e = exam();
    e.bonus = [];
    e.cancel = [];
    e.sections = [{ label: "All", last: n, points: 1, penalty: 0.25 }];
    const counts = Array.from({ length: n }, (_, i) => 2 + (i % 9));
    const key = counts.map((c) => c - 1);
    e.keys.A = key.map((i) => "ABCDEFGHIJ"[i]).join("");
    const picks = key.map((v, i) => [[v], [0], [], [0, 1]][i % 4]);
    const expected = picks.reduce(
      (sum, a, i) =>
        sum + (a.length === 1 && a[0] === key[i] ? 1 : a.length ? -0.25 : 0),
      0,
    );
    assert.equal(
      grade(e, { set: "A", counts, picks }).score,
      Math.max(0, expected),
    );
  }
});

test("roster CSV preserves quoted names, leading zeros and Unicode identities", () => {
  const { parseRoster, norm } = require("../omr_grader/camera/studio/rules.js");
  assert.deepEqual(parseRoster('\uFEFF"001","Doe, Jane"\r\n002,"A ""B"""'), [
    {roll:"001",name:"Doe, Jane"}, {roll:"002",name:'A "B"'}
  ]);
  assert.equal(norm("  ＡＢ  ０１ "), norm("AB 01"));
  assert.notEqual(norm("001"), norm("1"));
  assert.throws(() => parseRoster('001,"Open'), /quoted/);
  const e = exam();
  e.roster = [{roll:"Ａ０１",name:"One"},{roll:"A01",name:"Two"}];
  assert.throws(() => validate(e), /duplicate roster/);
});
