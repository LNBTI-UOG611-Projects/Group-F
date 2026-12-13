// Owner: Sasindi (Employee). One inspection, one task at a time:
// Scheduled -> Start; In progress -> add updates, then complete with findings + severity;
// Completed -> result and the treatment safety checklist.
// For the interim the changes are kept in the app (sample data). After the interim these
// buttons will call the same API as the web pages (/api/employee/inspections/...).
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Badge, Button, Card, Chip, InfoRow, TopBar, capitalize, confirmAction, styles } from "../components/ui";
import { colors } from "../theme/colors";

const SEVERITIES = ["low", "medium", "high"];

// Same 5 checks as the web Treatment card
const SAFETY_CHECKS = [
  "I explained the precautions and the stay-out time to the customer",
  "Children, other people and pets are away from the area",
  "Food, dishes and drinking water are covered or removed",
  "I am wearing the protective equipment",
  "I cleaned up and left the area safe",
];

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function InspectionScreen({ inspection, onBack, onChange }) {
  const [note, setNote] = useState("");
  const [findings, setFindings] = useState("");
  const [severity, setSeverity] = useState("");
  const [error, setError] = useState("");
  const [checks, setChecks] = useState([]); // indexes of ticked safety checks
  const [treatmentDone, setTreatmentDone] = useState(false);

  const { location, request } = inspection;

  function handleStart() {
    confirmAction("Start this inspection?", "Start when you arrive at the location.", "Start", () =>
      onChange({ ...inspection, status: "in_progress" })
    );
  }

  function handleAddUpdate() {
    if (note.trim().length < 3) return setError("Please write an update (at least 3 characters).");
    setError("");
    onChange({
      ...inspection,
      progressUpdates: [...inspection.progressUpdates, { note: note.trim(), time: nowTime() }],
    });
    setNote("");
  }

  function handleComplete() {
    if (findings.trim().length < 10) return setError("Please describe what you found (at least 10 characters).");
    if (!severity) return setError("Please choose a severity.");
    setError("");
    confirmAction("Complete this inspection?", "The customer will see it as completed.", "Complete", () =>
      onChange({ ...inspection, status: "completed", findings: findings.trim(), severity })
    );
  }

  function toggleCheck(index) {
    setChecks(checks.includes(index) ? checks.filter((i) => i !== index) : [...checks, index]);
  }

  return (
    <View style={styles.screen}>
      <TopBar title={location.name} subtitle={inspection.scheduledAt} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Where and what */}
        <Card title="Inspection" right={<Badge status={inspection.status} />}>
          <InfoRow label="Address" value={`${location.addressLine1}, ${location.city}`} />
          <InfoRow label="Contact" value={`${location.contactPerson} · ${location.contactNumber}`} />
          <InfoRow label="Service" value={request.service} />
          <InfoRow label="Pests" value={request.pests} />
          <InfoRow label="Priority" value={capitalize(request.priority)} highlight={request.priority === "high"} />
          <InfoRow label="Problem" value={request.description} />
          <InfoRow label="At premises" value={inspection.atPremises} highlight={inspection.atPremises !== "None of the listed groups"} />
        </Card>

        {/* Progress notes */}
        {inspection.progressUpdates.length > 0 && (
          <Card title="Updates">
            {inspection.progressUpdates.map((update, index) => (
              <View key={index} style={local.update}>
                <Text style={local.updateTime}>{update.time}</Text>
                <Text style={local.updateNote}>{update.note}</Text>
              </View>
            ))}
          </Card>
        )}

        {/* One task per screen, depending on the status */}
        {inspection.status === "scheduled" && (
          <Card title="Ready to start?">
            <Text style={styles.muted}>Press Start when you arrive at the location.</Text>
            <Button title="Start inspection" onPress={handleStart} />
          </Card>
        )}

        {inspection.status === "in_progress" && (
          <>
            <Card title="Add an update">
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]}
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Checked the kitchen, droppings near the store room"
                placeholderTextColor={colors.textMuted}
                multiline
              />
              <Button title="Add update" variant="secondary" onPress={handleAddUpdate} />
            </Card>

            <Card title="Complete inspection">
              <Text style={styles.label}>Findings</Text>
              <TextInput
                style={[styles.input, { minHeight: 90, textAlignVertical: "top" }]}
                value={findings}
                onChangeText={setFindings}
                placeholder="What did you find? Where? How bad is it?"
                placeholderTextColor={colors.textMuted}
                multiline
              />
              <Text style={styles.label}>Severity</Text>
              <View style={styles.row}>
                {SEVERITIES.map((level) => (
                  <Chip key={level} label={capitalize(level)} selected={severity === level} onPress={() => setSeverity(level)} />
                ))}
              </View>
              <Button title="Complete inspection" onPress={handleComplete} />
            </Card>
          </>
        )}

        {error ? <Text style={[styles.error, { marginBottom: 12 }]}>{error}</Text> : null}

        {inspection.status === "completed" && (
          <>
            <Card title="Result">
              <InfoRow label="Severity" value={capitalize(inspection.severity)} highlight={inspection.severity === "high"} />
              <InfoRow label="Findings" value={inspection.findings} />
            </Card>

            <Card
              title="Treatment safety"
              right={
                <Badge
                  status={treatmentDone ? "completed" : "approved"}
                  label={treatmentDone ? "Treatment done" : "Customer agreed"}
                />
              }
            >
              {treatmentDone ? (
                <Text style={styles.muted}>Treatment done. All safety checks were confirmed.</Text>
              ) : (
                <>
                  <Text style={[styles.muted, { marginBottom: 6 }]}>
                    The customer agreed. Tick every check before you finish.
                  </Text>
                  {SAFETY_CHECKS.map((label, index) => (
                    <Pressable key={label} style={local.check} onPress={() => toggleCheck(index)}>
                      <View style={[local.box, checks.includes(index) && local.boxOn]}>
                        {checks.includes(index) && <Text style={local.tick}>✓</Text>}
                      </View>
                      <Text style={local.checkText}>{label}</Text>
                    </Pressable>
                  ))}
                  <Button
                    title="Mark treatment as done"
                    disabled={checks.length !== SAFETY_CHECKS.length}
                    onPress={() => setTreatmentDone(true)}
                  />
                </>
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const local = {
  update: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  updateTime: { color: colors.textMuted, fontSize: 12 },
  updateNote: { color: colors.text, fontSize: 14, marginTop: 2 },
  check: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 8, minHeight: 44 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  boxOn: { backgroundColor: colors.primary },
  tick: { color: colors.onPrimary, fontWeight: "700" },
  checkText: { flex: 1, color: colors.text, fontSize: 14 },
};
