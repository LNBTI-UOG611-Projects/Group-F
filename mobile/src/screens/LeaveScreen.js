// Owner: Sasindi (Employee). Leave: request leave (category, type, date, details) and see my requests.
// Same rules as the web Leave page. For the interim the list is sample data kept in the app.
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Badge, Button, Card, Chip, TopBar, confirmAction, notify, styles } from "../components/ui";
import { colors } from "../theme/colors";

const CATEGORIES = ["Annual leave", "Sick leave", "Casual leave", "Other"];
const TYPES = ["One day", "Half day", "Multiple days"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/; // 2026-12-30

export default function LeaveScreen({ leaveRequests, onAdd, onCancel }) {
  const [category, setCategory] = useState("");
  const [type, setType] = useState("One day");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  function handleSend() {
    if (!category) return setError("Please choose a leave category.");
    if (!DATE_PATTERN.test(date)) return setError("Please enter the date like 2026-12-30.");
    if (!reason.trim()) return setError("Please give the details.");
    setError("");
    onAdd({
      id: `leave-${Date.now()}`,
      leaveCategory: category,
      leaveType: type,
      dates: date,
      reason: reason.trim(),
      status: "pending",
    });
    setCategory("");
    setType("One day");
    setDate("");
    setReason("");
    notify("Leave request sent", "The Main Admin will approve or reject it.");
  }

  function handleCancel(request) {
    confirmAction("Cancel this leave request?", `${request.leaveCategory} on ${request.dates}`, "Cancel request", () =>
      onCancel(request.id)
    );
  }

  return (
    <View style={styles.screen}>
      <TopBar title="Leave" subtitle="Request leave and see your requests" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card title="Request leave">
          <Text style={styles.label}>Leave category</Text>
          <View style={styles.row}>
            {CATEGORIES.map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>

          <Text style={styles.label}>Type</Text>
          <View style={styles.row}>
            {TYPES.map((t) => (
              <Chip key={t} label={t} selected={type === t} onPress={() => setType(t)} />
            ))}
          </View>

          <Text style={styles.label}>Date</Text>
          <TextInput
            style={styles.input}
            value={date}
            onChangeText={setDate}
            placeholder="2026-12-30"
            placeholderTextColor={colors.textMuted}
            keyboardType="numbers-and-punctuation"
          />

          <Text style={styles.label}>Details</Text>
          <TextInput
            style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]}
            value={reason}
            onChangeText={setReason}
            placeholder="Why do you need this leave?"
            placeholderTextColor={colors.textMuted}
            multiline
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Send leave request" onPress={handleSend} />
        </Card>

        <Text style={[styles.label, { marginBottom: 8 }]}>My leave requests</Text>
        {leaveRequests.map((request) => (
          <Card key={request.id}>
            <View style={local.top}>
              <Text style={local.date}>{request.dates}</Text>
              <Badge status={request.status} />
            </View>
            <Text style={local.title}>
              {request.leaveCategory} · {request.leaveType}
            </Text>
            <Text style={styles.muted}>{request.reason}</Text>
            {request.status === "pending" && (
              <Button title="Cancel" variant="secondary" onPress={() => handleCancel(request)} />
            )}
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const local = {
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  date: { color: colors.primary, fontWeight: "600" },
  title: { color: colors.text, fontWeight: "700", fontSize: 15, marginBottom: 2 },
};
