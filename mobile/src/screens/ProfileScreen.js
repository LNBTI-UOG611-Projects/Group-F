// Owner: Sasindi (Employee). Profile: who I am, my work history totals, and Log out.
import { ScrollView, Text, View } from "react-native";
import { Button, Card, InfoRow, TopBar, capitalize, styles } from "../components/ui";
import { colors } from "../theme/colors";

export default function ProfileScreen({ employee, inspections, leaveRequests, onLogout }) {
  const completed = inspections.filter((i) => i.status === "completed");
  const updates = inspections.reduce((total, i) => total + i.progressUpdates.length, 0);
  const approvedLeave = leaveRequests.filter((r) => r.status === "approved").length;

  return (
    <View style={styles.screen}>
      <TopBar title="Profile" subtitle={employee.email} />
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <View style={local.avatar}>
            <Text style={local.initials}>
              {employee.fullName
                .split(" ")
                .map((word) => word[0])
                .join("")}
            </Text>
          </View>
          <Text style={local.name}>{employee.fullName}</Text>
          <Text style={[styles.muted, { textAlign: "center" }]}>Employee · {employee.employeeCode}</Text>
        </Card>

        <Card title="Work history">
          <InfoRow label="Completed" value={`${completed.length} inspection(s)`} />
          <InfoRow label="Updates" value={`${updates} progress update(s)`} />
          <InfoRow label="Leave" value={`${approvedLeave} approved request(s)`} />
          {completed.map((i) => (
            <Text key={i.id} style={local.history}>
              ✓ {i.location.name} · {i.scheduledAt} · {capitalize(i.severity)} severity
            </Text>
          ))}
        </Card>

        <Button title="Log out" variant="secondary" onPress={onLogout} />
      </ScrollView>
    </View>
  );
}

const local = {
  avatar: {
    alignSelf: "center",
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  initials: { color: colors.primary, fontSize: 26, fontWeight: "700" },
  name: { textAlign: "center", color: colors.text, fontSize: 20, fontWeight: "700" },
  history: { color: colors.text, fontSize: 14, marginTop: 8 },
};
