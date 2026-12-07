/* Firebase web-app config for the Salin-Suri Help Center.
 * (Web API keys are not secrets; access is protected by Authentication + Firestore rules.) */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDyCosTNPa8ZHSHa_gKuXQHlpBkXE55n60',
  authDomain: 'salin-suri-help-center.firebaseapp.com',
  projectId: 'salin-suri-help-center',
  storageBucket: 'salin-suri-help-center.firebasestorage.app',
  messagingSenderId: '699668377804',
  appId: '1:699668377804:web:fb94c2e9a48386d9e19269',
  measurementId: 'G-XWHLQ4TGXJ'
};

window.SALIN_SURI = {
  // "User ID" on the login page is turned into an email: <userId>@<userIdDomain>
  // (typing a full email address also works).
  userIdDomain: 'salin-suri.app',
  // Roles (from users/{uid}.role) allowed into this workspace.
  allowedRoles: ['super_admin', 'admin'],
  firebaseVersion: '10.14.1'
};
