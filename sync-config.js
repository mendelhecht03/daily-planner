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
window.PLANNER_FIREBASE = null;
