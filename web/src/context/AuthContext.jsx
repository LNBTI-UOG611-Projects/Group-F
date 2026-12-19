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
// Staff (Main Admin, Sub Admin, Employee) sign in in two steps: password, then a code
// we email them. Between the two steps user stays null (so no page opens) and
// pendingTwoFactor holds who is waiting to enter the code.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [pendingTwoFactor, setPendingTwoFactor] = useState(null); // { email, role } or null
  const [twoFactorInfo, setTwoFactorInfo] = useState(null); // what the code screen shows
  const [loading, setLoading] = useState(true);
  // true while "Continue with Google" is running, so the listener below does not
  // log the person out before their customer account exists (see loginWithGoogle)
  const googleFlow = useRef(false);

  // Decides what a profile from /api/auth/me means.
  // Returns true when the person still has to enter their emailed code.
  function applyProfile(profile) {
    const { twoFactor, ...rest } = profile;
    if (twoFactor?.required && !twoFactor.verified) {
      setUser(null);
      setPendingTwoFactor({ email: rest.email, role: rest.role });
      return true;
    }
    setPendingTwoFactor(null);
    setTwoFactorInfo(null);
    setUser(rest);
    return false;
  }

  useEffect(() => {
    // Firebase calls this when the page opens and whenever someone logs in or out
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setPendingTwoFactor(null);
        setTwoFactorInfo(null);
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
        applyProfile(profile);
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

  // A staff member's 12-hour code ran out while they were working (the server answered
  // "TWO_FACTOR_REQUIRED"): ask the server again, which shows the code screen
  useEffect(() => {
    async function onTwoFactorRequired() {
      try {
        applyProfile(await api.get("/api/auth/me"));
      } catch {
        /* the next click will show the problem */
      }
    }
    window.addEventListener("two-factor-required", onTwoFactorRequired);
    return () => window.removeEventListener("two-factor-required", onTwoFactorRequired);
  }, []);

  // Used by the login page. Returns the profile, or throws an Error.
  // Staff get { ...profile, needsTwoFactor: true }: the login page then shows the code screen
  // (a code has already been emailed) instead of opening their pages.
  async function login(email, password) {
    await signInWithEmailAndPassword(auth, email, password);

    try {
      const profile = await api.get("/api/auth/me");
      const needsTwoFactor = applyProfile(profile);
      if (needsTwoFactor) await requestTwoFactorCode();
      return { ...profile, needsTwoFactor };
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
        googleFlow.current = false;
        // Staff still owe their emailed code (see applyProfile)
        const needsTwoFactor = applyProfile(await api.get("/api/auth/me"));
        if (needsTwoFactor) await requestTwoFactorCode();
        return { ...result, needsTwoFactor };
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
    googleFlow.current = false;
    applyProfile(await api.get("/api/auth/me")); // new Google accounts are customers: no code needed
    return result.profile;
  }

  // New Google customer pressed Cancel instead of adding a phone number
  async function cancelGoogleSignUp() {
    googleFlow.current = false;
    await signOut(auth).catch(() => {});
    setUser(null);
  }

  // ---- 2-step sign-in for staff ----
  // Emails a new code. Never throws: if it fails, the code screen shows the reason
  // and the person can press "Send a new code".
  async function requestTwoFactorCode() {
    try {
      const info = await api.post("/api/auth/2fa/send", {});
      setTwoFactorInfo({ ...info, sentAt: Date.now(), problem: "" });
    } catch (error) {
      setTwoFactorInfo((old) => ({ ...(old || {}), sentAt: old?.sentAt || 0, problem: error.message }));
    }
  }

  // Checks the code. Throws an Error with the server's message when it is wrong.
  async function verifyTwoFactorCode(code) {
    await api.post("/api/auth/2fa/verify", { code });
    applyProfile(await api.get("/api/auth/me"));
  }

  async function logout() {
    await signOut(auth);
    setUser(null);
    setPendingTwoFactor(null);
    setTwoFactorInfo(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        loginWithGoogle,
        completeGoogleSignUp,
        cancelGoogleSignUp,
        pendingTwoFactor,
        twoFactorInfo,
        requestTwoFactorCode,
        verifyTwoFactorCode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Any page can call useAuth() to get { user, loading, login, logout, loginWithGoogle, pendingTwoFactor, ... }
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}