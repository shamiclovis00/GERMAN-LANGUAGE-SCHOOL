// Extracts the quiz banks that used to live in the React pages into one JSON
// file, so they can be seeded into the database (answers never ship to browsers).
// Usage: node scripts/extract-assessments.cjs <git-ref-or-worktree-file-prefix>
const fs = require("fs");
const path = require("path");
const { transformSync } = require("esbuild");
const root = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
function grab(src, startMarker) {
  const i = src.indexOf(startMarker);
  if (i < 0) throw new Error("marker not found: " + startMarker);
  let j = src.indexOf("=", i) + 1, depth = 0, k = j;
  for (; k < src.length; k++) {
    const c = src[k];
    if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") { depth--; if (depth === 0) { k++; break; } }
  }
  const js = transformSync(`module.exports = ${src.slice(j, k)};`, { loader: "ts" }).code;
  const m = { exports: null };
  new Function("module", js)(m);
  return m.exports;
}
const lessons = grab(read("src/pages/Lessons.tsx"), "const categories");
const assignments = grab(read("src/pages/Assignments.tsx"), "const assignmentBank");
const placement = grab(read("src/pages/PlacementTest.tsx"), "const questions");

const out = { lessons: [], assignments: [], placement: { id: "placement", questions: placement } };
for (const cat of lessons) for (const l of cat.lessons) out.lessons.push({ id: `lesson:${l.title}`, title: l.title, level: cat.level, questions: l.quiz });
for (const [level, list] of Object.entries(assignments)) list.forEach((a, idx) => out.assignments.push({ id: `assignment:${level}:${idx}`, level, slot: idx, title: a.title, questions: a.questions }));
fs.writeFileSync(path.join(root, "supabase/seed/assessments.json"), JSON.stringify(out, null, 2));
const n = out.lessons.reduce((s, l) => s + l.questions.length, 0) + out.assignments.reduce((s, a) => s + a.questions.length, 0) + placement.length;
console.log(`lessons=${out.lessons.length} assignments=${out.assignments.length} placement=${placement.length} questions total=${n}`);
