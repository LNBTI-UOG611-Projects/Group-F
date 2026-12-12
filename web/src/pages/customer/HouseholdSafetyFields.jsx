// Owner: Dulni (Customer). "Who is at the premises?" part of the service request form.
// Supervisor request: collect details about the people at the premises before chemicals are used.
// Only yes/no answers and an optional note (no names or medical details).
// Saved on the request as householdSafety:
//   { childrenPresent, olderAdultsPresent, pregnantPresent, petsPresent,
//     foodAreasPresent, breathingProblemsPresent, otherConcerns }
// The Sub Admin sees these answers and gets warnings when a chemical needs extra care.

// Each answer: the field name saved in the database and the words the customer sees
const QUESTIONS = [
  { key: "childrenPresent", label: "Children" },
  { key: "olderAdultsPresent", label: "Older adults" },
  { key: "pregnantPresent", label: "Someone pregnant" },
  { key: "petsPresent", label: "Pets" },
  { key: "foodAreasPresent", label: "Food areas (kitchen, food storage)" },
  { key: "breathingProblemsPresent", label: "Someone with breathing problems or allergies" },
];

function HouseholdSafetyFields({ value, onChange }) {
  // Tick / untick one answer
  const toggle = (key) => onChange({ ...value, [key]: !value[key] });

  return (
    <div className="cu-full cu-pest-group">
      <span className="cu-label">Who is at the premises?</span>
      <span className="text-muted cu-household-hint">
        Tick all that apply. We use this to choose safe chemicals and tell you the right precautions.
      </span>
      <div className="cu-pests">
        {QUESTIONS.map((question) => (
          <label className="cu-pest" key={question.key}>
            <input type="checkbox" checked={Boolean(value[question.key])} onChange={() => toggle(question.key)} />
            {question.label}
          </label>
        ))}
      </div>
      <div className="field cu-household-note">
        <label htmlFor="otherConcerns">Anything else we should know? (optional)</label>
        <input id="otherConcerns" maxLength={300} value={value.otherConcerns || ""}
          placeholder="e.g. Fish tank in the living room"
          onChange={(e) => onChange({ ...value, otherConcerns: e.target.value })} />
      </div>
    </div>
  );
}

export default HouseholdSafetyFields;
