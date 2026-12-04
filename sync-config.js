// Google sign-in and cloud sync settings.
//
// While this is null the planner works exactly as before: everything stays on this device
// and no sign-in button is shown. To turn sign-in on, replace null with the web app config
// from the Firebase console (Project settings > General > Your apps > SDK setup and
// configuration > Config). These values are public by design; Firestore security rules
// (firestore.rules) are what keep each person's planner private.
//
// window.PLANNER_FIREBASE = {
//   apiKey: "AIza...",
//   authDomain: "your-project.firebaseapp.com",
//   projectId: "your-project",
//   appId: "1:123456789:web:abc123"
// };
window.PLANNER_FIREBASE = {
  apiKey: "AIzaSyAe0pTRA2-m9Tv2oAS1-L9SdiXh1f7kHsw",
  authDomain: "daily-planner-pufbm.firebaseapp.com",
  projectId: "daily-planner-pufbm",
  storageBucket: "daily-planner-pufbm.firebasestorage.app",
  messagingSenderId: "191945965166",
  appId: "1:191945965166:web:a4e062bd03b058eb29f07f"
};
