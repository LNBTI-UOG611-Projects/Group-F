import { createContext, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth } from "../config/firebase";
import { api } from "../services/api";

const AuthContext = createContext(null);

// Wraps the whole app (see main.jsx) and remembers who is logged in.
// user = the profile from GET /api/auth/me:
//   { uid, email, role, customerId, employeeId }, or null when logged out
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Firebase calls this when the page opens and whenever someone logs in or out
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        // Ask our server who this is (it checks the token and the users collection)
        const profile = await api.get("/api/auth/me");
        setUser(profile);
      } catch {
        // No profile, archived account or server down: treat as logged out
        await signOut(auth).catch(() => {});
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe; // stop listening when the app closes
  }, []);

  // Used by the login page. Returns the profile, or throws an Error.
  async function login(email, password) {
    await signInWithEmailAndPassword(auth, email, password);

    try {
      const profile = await api.get("/api/auth/me");
      setUser(profile);
      return profile;
    } catch (error) {
      // Firebase accepted the password but our server refused the user
      await signOut(auth).catch(() => {});
      throw error;
    }
  }

  async function logout() {
    await signOut(auth);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Any page can call useAuth() to get { user, loading, login, logout }
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}