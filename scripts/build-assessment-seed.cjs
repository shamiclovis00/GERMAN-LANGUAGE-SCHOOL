// Writes the question bank (supabase/seed/assessments.json) into the
// server-graded-assessments migration, replacing everything after the marker.
// Usage: node scripts/build-assessment-seed.cjs
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const migration = path.join(root, "supabase/migrations/20261225140000_server_graded_assessments_and_chat.sql");
const MARKER = "-- Re-running updates the questions in place.";
const data = JSON.parse(fs.readFileSync(path.join(root, "supabase/seed/assessments.json"), "utf8"));
const q = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

const assessments = [
  ...data.lessons.map((l) => ({ id: l.id, kind: "lesson", level: l.level, slot: null, title: l.title, questions: l.questions })),
  ...data.assignments.map((a) => ({ id: a.id, kind: "assignment", level: a.level, slot: a.slot, title: a.title, questions: a.questions })),
  { id: "placement", kind: "placement", level: null, slot: null, title: "Placement Test", questions: data.placement.questions },
];

let sql = "\n";
sql += "INSERT INTO public.assessments (id, kind, level, slot, title) VALUES\n";
sql += assessments.map((a) => `  (${q(a.id)}, ${q(a.kind)}, ${q(a.level)}, ${a.slot ?? "NULL"}, ${q(a.title)})`).join(",\n");
sql += "\nON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, level = EXCLUDED.level, slot = EXCLUDED.slot, title = EXCLUDED.title;\n\n";
sql += "INSERT INTO public.assessment_questions (assessment_id, position, prompt, options, correct_index, level) VALUES\n";
const rows = [];
for (const a of assessments) a.questions.forEach((x, i) => rows.push(`  (${q(a.id)}, ${i}, ${q(x.question)}, ${q(JSON.stringify(x.options))}::jsonb, ${x.correct}, ${q(x.level ?? a.level)})`));
sql += rows.join(",\n");
sql += "\nON CONFLICT (assessment_id, position) DO UPDATE SET prompt = EXCLUDED.prompt, options = EXCLUDED.options, correct_index = EXCLUDED.correct_index, level = EXCLUDED.level;\n";

const src = fs.readFileSync(migration, "utf8").replace(/\r\n/g, "\n");
const at = src.indexOf(MARKER);
if (at < 0) throw new Error("marker missing");
fs.writeFileSync(migration, src.slice(0, at + MARKER.length) + "\n" + sql);
console.log(`seeded ${assessments.length} assessments, ${rows.length} questions`);
