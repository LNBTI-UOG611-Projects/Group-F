// Owner: Sasindi (Employee). "Assignments": all my inspections, with a To do / Completed filter.
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Badge, Card, Chip, TopBar, styles } from "../components/ui";
import { colors } from "../theme/colors";

const FILTERS = [
  { value: "todo", label: "To do", statuses: ["scheduled", "in_progress"] },
  { value: "completed", label: "Completed", statuses: ["completed"] },
  { value: "all", label: "All", statuses: null },
];

export default function AssignmentsScreen({ inspections, onOpenInspection }) {
  const [filter, setFilter] = useState("todo");
  const selected = FILTERS.find((f) => f.value === filter);
  const shown = selected.statuses
    ? inspections.filter((i) => selected.statuses.includes(i.status))
    : inspections;

  return (
    <View style={styles.screen}>
      <TopBar title="My Assignments" subtitle="Inspections the Sub Admin gave me" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          {FILTERS.map((f) => (
            <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
          ))}
        </View>

        {shown.length === 0 && (
          <Card>
            <Text style={styles.muted}>No inspections here.</Text>
          </Card>
        )}

        {shown.map((inspection) => (
          <Pressable key={inspection.id} onPress={() => onOpenInspection(inspection.id)}>
            <Card>
              <View style={local.top}>
                <Text style={local.date}>{inspection.scheduledAt}</Text>
                <Badge status={inspection.status} />
              </View>
              <Text style={local.place}>{inspection.location.name}</Text>
              <Text style={styles.muted}>
                {inspection.location.addressLine1}, {inspection.location.city}
              </Text>
              <Text style={styles.muted}>
                {inspection.request.service} · {inspection.request.pests}
              </Text>
              <View style={local.bottom}>
                <Text style={inspection.request.priority === "high" ? local.high : styles.muted}>
                  {inspection.request.priority === "high" ? "High priority" : ""}
                </Text>
                <Text style={local.open}>Open ›</Text>
              </View>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const local = {
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  bottom: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  date: { color: colors.primary, fontWeight: "600" },
  place: { color: colors.text, fontWeight: "700", fontSize: 16, marginBottom: 2 },
  high: { color: colors.danger, fontWeight: "600" },
  open: { color: colors.primary, fontWeight: "700" },
};
