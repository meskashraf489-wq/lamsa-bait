import { ApiError } from "./api-error";

const SDK_VERSION = "13.4.0";
const CDN_ROOT = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`;

const config = {
  // Firebase web configuration is public client metadata; Firestore rules protect the data.
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || "AIzaSyCaEF3IUXQ_6mx272JxyimXrDL9wo77uHQ",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || "misk-bea95.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || "misk-bea95",
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || "1:792296018899:web:11517aa3cc2fe013435526",
};

type Runtime = Record<string, any> & { auth: any; db: any };
let runtimePromise: Promise<Runtime> | null = null;

export function firebaseClient(): Promise<Runtime> {
  if (!config.apiKey) throw new ApiError("firebase_config_missing", 503);
  if (!runtimePromise) {
    const load = (name: string) => import(/* @vite-ignore */ `${CDN_ROOT}/firebase-${name}.js`);
    runtimePromise = Promise.all([load("app"), load("auth"), load("firestore")]).then(
      ([appSdk, authSdk, firestoreSdk]) => {
        const app = appSdk.initializeApp(config);
        const auth = authSdk.getAuth(app);
        const db = firestoreSdk.getFirestore(app);
        return { ...authSdk, ...firestoreSdk, auth, db };
      },
    );
  }
  return runtimePromise;
}
