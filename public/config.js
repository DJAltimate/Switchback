// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCatX_txHNsOYwBlyFs9v4TnCPmvaT8Aj8",
  authDomain: "switchback-f1c93.firebaseapp.com",
  projectId: "switchback-f1c93",
  storageBucket: "switchback-f1c93.firebasestorage.app",
  messagingSenderId: "991547774129",
  appId: "1:991547774129:web:0966a6a78726f9c505be90",
  measurementId: "G-J0PTZVSKCR"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
