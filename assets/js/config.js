// Firebase web settings. These values are public by design: they only say which project to use.
// firestore.rules is what protects the data. Until they are filled in, the site says that
// signing in is not available yet.
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  appId: "",
};

// On your own computer the site always uses the local emulators and never the real project.
export const useEmulators = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);
export const emulatorConfig = { apiKey: "demo-key", authDomain: "demo-sattva.firebaseapp.com", projectId: "demo-sattva" };
export const AUTH_EMULATOR = "http://127.0.0.1:9099";
export const FIRESTORE_EMULATOR = { host: "127.0.0.1", port: 8080 };
