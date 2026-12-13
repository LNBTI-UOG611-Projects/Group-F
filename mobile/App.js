// Owner: Sasindi (Employee). The Employee mobile app (React Native + Expo).
// App.js decides which screen to show: Login, or the 4 tabs at the bottom
// (Today, Assignments, Leave, Profile), or one inspection.
// It also keeps the sample data, so a change on one screen shows on the others.
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./src/theme/colors";
import { sampleEmployee, sampleInspections, sampleLeaveRequests } from "./src/data/sampleData";
import LoginScreen from "./src/screens/LoginScreen";
import TodayScreen from "./src/screens/TodayScreen";
import AssignmentsScreen from "./src/screens/AssignmentsScreen";
import InspectionScreen from "./src/screens/InspectionScreen";
import LeaveScreen from "./src/screens/LeaveScreen";
import ProfileScreen from "./src/screens/ProfileScreen";

const TABS = [
  { key: "today", label: "Today", icon: "◉" },
  { key: "assignments", label: "Assignments", icon: "☰" },
  { key: "leave", label: "Leave", icon: "✎" },
  { key: "profile", label: "Profile", icon: "☺" },
];

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [tab, setTab] = useState("today");
  const [openId, setOpenId] = useState(null); // the inspection that is open, or null
  const [inspections, setInspections] = useState(sampleInspections);
  const [leaveRequests, setLeaveRequests] = useState(sampleLeaveRequests);

  // Replace one inspection in the list after Start / Update / Complete
  function updateInspection(changed) {
    setInspections(inspections.map((i) => (i.id === changed.id ? changed : i)));
  }

  function addLeave(request) {
    setLeaveRequests([request, ...leaveRequests]);
  }

  function cancelLeave(id) {
    setLeaveRequests(leaveRequests.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r)));
  }

  function logout() {
    setLoggedIn(false);
    setTab("today");
    setOpenId(null);
  }

  if (!loggedIn) {
    return (
      <>
        <LoginScreen onLogin={() => setLoggedIn(true)} />
        <StatusBar style="light" />
      </>
    );
  }

  // One inspection is open: show it full screen (with a Back button)
  const openInspection = inspections.find((i) => i.id === openId);
  let screen;
  if (openInspection) {
    screen = (
      <InspectionScreen
        key={openInspection.id}
        inspection={openInspection}
        onBack={() => setOpenId(null)}
        onChange={updateInspection}
      />
    );
  } else if (tab === "assignments") {
    screen = <AssignmentsScreen inspections={inspections} onOpenInspection={setOpenId} />;
  } else if (tab === "leave") {
    screen = <LeaveScreen leaveRequests={leaveRequests} onAdd={addLeave} onCancel={cancelLeave} />;
  } else if (tab === "profile") {
    screen = (
      <ProfileScreen
        employee={sampleEmployee}
        inspections={inspections}
        leaveRequests={leaveRequests}
        onLogout={logout}
      />
    );
  } else {
    screen = (
      <TodayScreen
        employee={sampleEmployee}
        inspections={inspections}
        leaveRequests={leaveRequests}
        onOpenInspection={setOpenId}
      />
    );
  }

  return (
    <View style={styles.app}>
      <View style={styles.body}>{screen}</View>

      {/* Bottom tabs */}
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = tab === t.key && !openInspection;
          return (
            <Pressable
              key={t.key}
              style={styles.tab}
              onPress={() => {
                setOpenId(null);
                setTab(t.key);
              }}
            >
              <Text style={[styles.tabIcon, active && styles.tabActive]}>{t.icon}</Text>
              <Text style={[styles.tabLabel, active && styles.tabActive]}>{t.label}</Text>
              {active && <View style={styles.tabMarker} />}
            </Pressable>
          );
        })}
      </View>

      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingBottom: 24, // space for the phone's home bar
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: "center", minHeight: 48, justifyContent: "center" },
  tabIcon: { fontSize: 20, color: colors.textMuted },
  tabLabel: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  tabActive: { color: colors.primary, fontWeight: "700" },
  tabMarker: { width: 24, height: 3, borderRadius: 2, backgroundColor: colors.accent, marginTop: 4 },
});
