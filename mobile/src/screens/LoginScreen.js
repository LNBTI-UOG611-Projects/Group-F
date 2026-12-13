// Owner: Sasindi (Employee). Login screen.
// For the interim it checks the form and opens the app with sample data.
// After the interim: sign in with Firebase, like the web login.
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Button, Card, TopBar, styles } from "../components/ui";
import { colors } from "../theme/colors";

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function handleSignIn() {
    // Simple checks in the app (the server will check again later)
    if (!email.includes("@")) return setError("Please enter your email address.");
    if (password.length < 6) return setError("Please enter your password (at least 6 characters).");
    setError("");
    onLogin(email);
  }

  return (
    <View style={styles.screen}>
      <TopBar title="PCI Colombo" subtitle="Employee App" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card title="Sign in">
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

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button title="Sign in" onPress={handleSignIn} />
        </Card>
        <Text style={[styles.muted, { textAlign: "center" }]}>Demo version · sample data</Text>
      </ScrollView>
    </View>
  );
}
