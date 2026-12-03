import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
const firebaseConfig = {
  apiKey: "AIzaSyCl3fMhPAmaraJrvmGAy0eAK54ga5NTIlk",
  authDomain: "cacapos-d14cc.firebaseapp.com",
  projectId: "cacapos-d14cc",
  storageBucket: "cacapos-d14cc.firebasestorage.app",
  messagingSenderId: "90757939656",
  appId: "1:90757939656:web:68a9d0e50879c55afbc0fd",
  measurementId: "G-W7JF7PH39B"
};
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);