// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyB5TTl0vYxOJM3oN2QS0vCtyzgsXLE_lSg",
  authDomain: "retailiq-12b94.firebaseapp.com",
  projectId: "retailiq-12b94",
  storageBucket: "retailiq-12b94.firebasestorage.app",
  messagingSenderId: "1016199399527",
  appId: "1:1016199399527:web:64599297ca06521c662cc2",
  measurementId: "G-NVT9G5XZLB"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const analytics = getAnalytics(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();