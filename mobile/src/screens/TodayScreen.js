// Owner: Sasindi (Employee). "Today": the first screen after login.
// Counts, the next inspection with one big button, and today's list.
import { Pressable, ScrollView, Text, View } from "react-native";
import { Badge, Button, Card, TopBar, styles } from "../components/ui";
import { colors } from "../theme/colors";

export default function TodayScreen({ employee, inspections, leaveRequests, onOpenInspection }) {
  const toDo = inspections.filter((i) => i.status === "scheduled" || i.status === "in_progress");
  const today = toDo.filter((i) => i.isToday);
  const pendingLeave = leaveRequests.filter((r) => r.status === "pending").length;

  // Finish what I started first, otherwise the first scheduled one
  const next = toDo.find((i) => i.status === "in_progress") || toDo[0];

  return (
    <View style={styles.screen}>
      <TopBar title={`Hello, ${employee.fullName}`} subtitle="Here is your work for today" />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Three numbers */}
        <View style={local.stats}>
          <Stat label="Today" value={today.length} />
          <Stat label="To do" value={toDo.length} />
          <Stat label="Leave pending" value={pendingLeave} />
        </View>

        <Card title="Next inspection" right={next && <Badge status={next.status} />}>
          {next ? (
            <>
              <Text style={local.date}>{next.scheduledAt}</Text>
              <Text style={local.place}>{next.location.name}</Text>
              <Text style={styles.muted}>
                {next.location.addressLine1}, {next.location.city}
              </Text>
              <Text style={styles.muted}>
                {next.request.service} · {next.request.pests}
              </Text>
              <Button
                title={next.status === "in_progress" ? "Continue inspection" : "Open inspection"}
                onPress={() => onOpenInspection(next.id)}
              />
            </>
          ) : (
            <Text style={styles.muted}>Nothing to do right now.</Text>
          )}
        </Card>

        <Card title="Today">
          {today.length === 0 && <Text style={styles.muted}>No inspections today.</Text>}
          {today.map((inspection) => (
            <Pressable key={inspection.id} style={local.item} onPress={() => onOpenInspection(inspection.id)}>
              <View style={{ flex: 1 }}>
                <Text style={local.date}>{inspection.scheduledAt}</Text>
                <Text style={local.place}>{inspection.location.name}</Text>
              </View>
              <Badge status={inspection.status} />
            </Pressable>
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }) {
  return (
    <View style={local.stat}>
      <Text style={local.statValue}>{value}</Text>
      <Text style={local.statLabel}>{label}</Text>
    </View>
  );
}

const local = {
  stats: { flexDirection: "row", gap: 8, marginBottom: 12 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    alignItems: "center",
  },
  statValue: { fontSize: 26, fontWeight: "700", color: colors.primary },
  statLabel: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  date: { color: colors.primary, fontWeight: "600", fontSize: 14 },
  place: { color: colors.text, fontWeight: "700", fontSize: 16, marginVertical: 2 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
};
