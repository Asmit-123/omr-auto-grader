// A shared catalogue, not a conversion or a second grading implementation.
function workspaceEntries(exams, legacy = [], query = "") {
  const entries = exams.map(x => ({id:x.id, source:"studio", name:x.name,
    questions:x.keys.A.length, count:x.results.length, updated:x.updated || 0,
    detail:"Sets " + Object.keys(x.keys).filter(k=>x.keys[k]).join(", ")}));
  for (const x of legacy) {
    if (!x || typeof x.id !== "string" || typeof x.name !== "string" || !Array.isArray(x.records)) continue;
    entries.push({id:x.id, source:"classic", name:x.name, questions:x.questions || 0,
      count:x.records.length, updated:x.updated || 0, detail:x.session ? "Classic · this web session" : "Classic · saved on this device",
      queued:!!x.queued, drafts:x.drafts || 0});
  }
  const text = query.normalize("NFKC").trim().toLowerCase();
  return entries.filter(x=>(x.name+" "+x.detail).normalize("NFKC").toLowerCase().includes(text))
    .sort((a,b)=>b.updated-a.updated || a.name.localeCompare(b.name));
}
if(typeof module!=="undefined")module.exports={workspaceEntries};
