// Owner: Sasindi (Employee). Small building blocks used by every screen of the mobile app,
// so all screens look the same (official colours from theme/colors.js).
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme/colors";

// Burgundy bar at the top of every screen. "onBack" shows a back arrow.
export function TopBar({ title, subtitle, onBack }) {
  return (
    <View style={styles.topBar}>
      {onBack && (
        <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
      )}
      <Text style={styles.topTitle}>{title}</Text>
      {subtitle ? <Text style={styles.topSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

// White card with an optional title and something on the right (e.g. a badge)
export function Card({ title, right, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {(title || right) && (
        <View style={styles.cardHeader}>
          {title ? <Text style={styles.cardTitle}>{title}</Text> : <View />}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

// Status pill, same colours as the web StatusBadge
const BADGE_TONES = {
  scheduled: ["info", "Scheduled"],
  in_progress: ["info", "In progress"],
  completed: ["success", "Completed"],
  approved: ["success", "Approved"],
  pending: ["warning", "Pending"],
  cancelled: ["danger", "Cancelled"],
  rejected: ["danger", "Rejected"],
};

// "label" is optional, e.g. <Badge status="approved" label="Customer agreed" />
export function Badge({ status, label }) {
  const [tone, defaultLabel] = BADGE_TONES[status] || ["info", status];
  return (
    <View style={[styles.badge, { backgroundColor: colors[`${tone}Bg`] }]}>
      <Text style={[styles.badgeText, { color: colors[tone] }]}>{label || defaultLabel}</Text>
    </View>
  );
}

// Big button (at least 48 px tall, easy to tap with gloves in the field)
export function Button({ title, onPress, variant = "primary", disabled }) {
  const secondary = variant === "secondary";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        secondary ? styles.buttonSecondary : styles.buttonPrimary,
        pressed && !secondary && { backgroundColor: colors.primaryDark },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && { color: colors.primary }]}>{title}</Text>
    </Pressable>
  );
}

// A choice you tap (e.g. severity, leave category). "selected" makes it burgundy.
export function Chip({ label, selected, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

// Ask "Are you sure?" and run onOk only if the user agrees.
// On a phone this is the normal pop-up (Alert). In a browser (Expo web) Alert does
// nothing, so we use the browser's confirm box instead. Works the same in both.
export function confirmAction(title, message, okLabel, onOk) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: okLabel, onPress: onOk },
  ]);
}

// Shows a short message (phone pop-up, or browser alert on the web)
export function notify(title, message) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

// "medium" -> "Medium"
export function capitalize(text) {
  if (!text) return "-";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// One "label: value" line in a card
export function InfoRow({ label, value, highlight }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, highlight && { color: colors.danger, fontWeight: "600" }]}>{value}</Text>
    </View>
  );
}

// Small grey heading above a group of fields
export function Label({ children }) {
  return <Text style={styles.label}>{children}</Text>;
}

export const styles = StyleSheet.create({
  topBar: {
    backgroundColor: colors.primary,
    paddingTop: 56,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  backButton: { marginBottom: 8 },
  backText: { color: colors.onPrimary, fontSize: 16 },
  topTitle: { color: colors.onPrimary, fontSize: 24, fontWeight: "700" },
  topSubtitle: { color: colors.onPrimary, fontSize: 14, marginTop: 4, opacity: 0.9 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },

  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: "600" },

  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 8,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: "600" },

  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginRight: 8,
    marginBottom: 8,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 14 },
  chipTextSelected: { color: colors.onPrimary, fontWeight: "600" },

  infoRow: { flexDirection: "row", paddingVertical: 4 },
  infoLabel: { width: 110, color: colors.textMuted, fontSize: 14, fontWeight: "600" },
  infoValue: { flex: 1, color: colors.text, fontSize: 14 },

  label: { color: colors.text, fontSize: 14, fontWeight: "600", marginTop: 8, marginBottom: 6 },

  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
    color: colors.text,
    fontSize: 15,
  },
  error: { color: colors.danger, fontSize: 13, marginTop: 4 },
  muted: { color: colors.textMuted, fontSize: 14 },
  row: { flexDirection: "row", flexWrap: "wrap" },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
});
