// Firebase web settings. These values are public by design: they only say which project to use.
// firestore.rules is what protects the data. Until they are filled in, the site says that
// signing in is not available yet.
export const firebaseConfig = {
  apiKey: "AIzaSyBlBcFxhaw4PPoyNY2klcfq3HE6_DwLlo4",
  authDomain: "sattva-platform.firebaseapp.com",
  projectId: "sattva-platform",
  appId: "1:36395712909:web:b8f4132556e7e0b45dfdc4",
};

// On your own computer the site always uses the local emulators and never the real project.
export const useEmulators = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);
export const emulatorConfig = { apiKey: "demo-key", authDomain: "demo-sattva.firebaseapp.com", projectId: "demo-sattva" };
export const AUTH_EMULATOR = "http://127.0.0.1:9099";
export const FIRESTORE_EMULATOR = { host: "127.0.0.1", port: 8080 };

// Selling a course: the address of the payment service (payments/) and PayPal's client ID, which is public too.
// Until both are filled in, the page of a course says that it can't be bought here yet.
const livePayments = {
    service: "https://sattva-payments.sattva-platform.workers.dev",
    paypalClientId: "BAAhmcopoR45rCS_651pyLpo1nHaBI6EGUVK_UhwtsQOC-4DlOJV53w0Dzp2lpJiKKCJQapwrzyD-ICTsc",  // sandbox: test payments only
};
export const payments = useEmulators ? { service: "http://127.0.0.1:8787", paypalClientId: "test" } : livePayments;
