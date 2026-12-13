/**
 * Firebase Authentication (Google Sign-In) Configuration
 *
 * 2-Minute Setup Guide:
 * 1. Open https://console.firebase.google.com and create/select a project.
 * 2. Go to Build -> Authentication -> Sign-in method -> Enable "Google".
 * 3. Go to Project Settings -> Your apps -> Add Web App (</>) and copy firebaseConfig below.
 * 4. Under Authentication -> Settings -> Authorized domains, ensure "localhost" is listed.
 *
 * Until keys are filled in, the portal automatically guides you to the working
 * Local Offline Fallback Login so your classroom exhibit never stalls!
 */

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCSv44kKWA4D_xCLNzZj1zPyykVimx7jw0",
  authDomain: "um-lib-noise-monitor-553682.firebaseapp.com",
  projectId: "um-lib-noise-monitor-553682",
  storageBucket: "um-lib-noise-monitor-553682.firebasestorage.app",
  messagingSenderId: "105658027003",
  appId: "1:105658027003:web:d565eab27d87aab3cdd95e"
};

export function isFirebaseConfigured() {
  return (
    FIREBASE_CONFIG.apiKey &&
    !FIREBASE_CONFIG.apiKey.startsWith("PASTE_") &&
    FIREBASE_CONFIG.projectId &&
    !FIREBASE_CONFIG.projectId.startsWith("PASTE_")
  );
}

/**
 * Triggers a Google Sign-In popup via Firebase Web SDK (v10 CDN).
 * Optional `strictUmDomain` hints Google to show @umindanao.edu.ph accounts first.
 */
export async function signInWithGooglePopup(strictUmDomain = false) {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase keys are not configured yet in server/public/firebase-config.js. Use Local Offline Login below, or paste your Firebase Web App keys to activate Google Sign-In."
    );
  }

  const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup }] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js")
  ]);

  const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();

  // Always show account chooser without locking hd so whitelisted Gmail librarians
  // can pick their account while the backend enforces @umindanao.edu.ph for students.
  provider.setCustomParameters({ prompt: "select_account" });

  const result = await signInWithPopup(auth, provider);
  return {
    email: result.user.email,
    name: result.user.displayName || result.user.email.split("@")[0],
    photoUrl: result.user.photoURL || null
  };
}
