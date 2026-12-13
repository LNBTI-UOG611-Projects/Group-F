import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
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
  // true while "Continue with Google" is running, so the listener below does not
  // log the person out before their customer account exists (see loginWithGoogle)
  const googleFlow = useRef(false);

  useEffect(() => {
    // Firebase calls this when the page opens and whenever someone logs in or out
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      if (googleFlow.current) {
        setLoading(false); // loginWithGoogle sets the user itself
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

  // "Continue with Google" (login and sign-up pages).
  // 1. Google pop-up, 2. our server: POST /api/auth/google
  // Returns { needsDetails: false, profile } when logged in, or
  //         { needsDetails: true, email, displayName } for a new customer: the page then asks
  //         for a phone number and calls completeGoogleSignUp (or cancelGoogleSignUp).
  async function loginWithGoogle() {
    googleFlow.current = true;
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" }); // always let them choose
      await signInWithPopup(auth, provider);

      const result = await api.post("/api/auth/google", {});
      if (!result.needsDetails) {
        setUser(result.profile);
        googleFlow.current = false;
      }
      return result;
    } catch (error) {
      googleFlow.current = false;
      await signOut(auth).catch(() => {});
      throw error;
    }
  }

  // New Google customer: save the phone number and create the account
  async function completeGoogleSignUp(contactNumber) {
    const result = await api.post("/api/auth/google", { contactNumber });
    setUser(result.profile);
    googleFlow.current = false;
    return result.profile;
  }

  // New Google customer pressed Cancel instead of adding a phone number
  async function cancelGoogleSignUp() {
    googleFlow.current = false;
    await signOut(auth).catch(() => {});
    setUser(null);
  }

  async function logout() {
    await signOut(auth);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, loginWithGoogle, completeGoogleSignUp, cancelGoogleSignUp }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Any page can call useAuth() to get { user, loading, login, logout, loginWithGoogle, ... }
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}