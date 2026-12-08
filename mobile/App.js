import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "./src/theme/colors";

export default function App() {
  // What the user types is kept in "state" so the screen can update.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleSignIn() {
    // Placeholder: the real login (Firebase + our server) is connected later.
    Alert.alert("Not connected yet", "Login will be connected to the server soon.");
  }

  return (
    <View style={styles.screen}>
      {/* Burgundy top bar with the company name */}
      <View style={styles.topBar}>
        <Text style={styles.brand}>PCI Colombo</Text>
        <Text style={styles.subtitle}>Employee App</Text>
      </View>

      {/* White card with the login form */}
      <View style={styles.card}>
        <Text style={styles.heading}>Sign in</Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          placeholderTextColor={colors.textMuted}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
        />

        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          onPress={handleSignIn}
        >
          <Text style={styles.buttonText}>Sign in</Text>
        </Pressable>
      </View>

      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: {
    backgroundColor: colors.primary,
    paddingTop: 64,
    paddingBottom: 32,
    paddingHorizontal: 24,
  },
  brand: { color: colors.onPrimary, fontSize: 28, fontWeight: "700" },
  subtitle: { color: colors.onPrimary, fontSize: 16, marginTop: 4 },
  card: {
    backgroundColor: colors.surface,
    margin: 24,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: { color: colors.primary, fontSize: 22, fontWeight: "700", marginBottom: 16 },
  label: { color: colors.text, fontSize: 14, fontWeight: "600", marginBottom: 6 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    color: colors.text,
    marginBottom: 16,
  },
  button: {
    backgroundColor: colors.primary,
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  buttonPressed: { backgroundColor: colors.primaryDark },
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: "600" },
});