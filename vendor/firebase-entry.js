// Entry for the Firebase bundle in vendor/firebase.js. Rebuild with:
//   npm i firebase@13.4.0 esbuild && npx esbuild vendor/firebase-entry.js --bundle --format=esm --minify --legal-comments=eof --outfile=vendor/firebase.js
export { initializeApp } from 'firebase/app';
export { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut, connectAuthEmulator, reauthenticateWithPopup, reauthenticateWithRedirect } from 'firebase/auth';
export { getFirestore, connectFirestoreEmulator, doc, collection, onSnapshot, writeBatch } from 'firebase/firestore';
