# Salin-Suri Support – Firebase Setup Guide

The app uses **Firebase Authentication** (login) and **Cloud Firestore** (tickets, articles, user profiles).
Until you fill in `firebase-config.js`, it runs in offline preview mode with no data (nothing is saved).

Files involved: `firebase-config.js` (you edit), `data.js` (data layer), `firestore.rules`, `firestore.indexes.json`.

---

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com and sign in with a Google account.
2. **Add project** → name it (e.g. `salin-suri-support`) → Google Analytics is optional → **Create project**.

## 2. Register the web app and copy the config
1. Project overview → click the **`</>` Web** icon.
2. Nickname: `salin-suri-support-web`. Skip Firebase Hosting for now → **Register app**.
3. Copy the `firebaseConfig` values and paste them into `firebase-config.js`, replacing every `YOUR_...` placeholder.
   (These values are not secrets; your security rules protect the data.)

## 3. Turn on Authentication
1. Build → **Authentication** → **Get started**.
2. **Sign-in method** → **Email/Password** → enable → **Save**.

The login page's "User ID" becomes an email: typing `hans.lee` signs in as `hans.lee@salin-suri.app`
(change the domain in `firebase-config.js` → `userIdDomain`). A full email address also works.

## 4. Create the Firestore database
1. Build → **Firestore Database** → **Create database**.
2. Choose a location close to your users (it cannot be changed later) → **Production mode** → **Enable**.

## 5. Publish the security rules
1. Firestore → **Rules** tab.
2. Replace everything with the contents of `firestore.rules` → **Publish**.

## 6. Create your first Super Admin
A user needs both an Auth account and a profile document.

1. Authentication → **Users** → **Add user**: email `hans.lee@salin-suri.app`, a password (6+ characters).
   Copy the generated **User UID**.
2. Firestore → **Start collection** → ID `users` → **Document ID = the User UID** you copied. Fields:

   | Field | Type | Value |
   |---|---|---|
   | `userId` | string | `hans.lee` |
   | `displayName` | string | `Hans Lee` |
   | `role` | string | `super_admin` |

Only accounts whose `role` is `super_admin` or `admin` are let into this workspace.

### Create an Admin (optional)
Repeat the two steps above for each Admin, with `role` = `admin`.
(Authentication → Add user, then a `users/{UID}` document with `userId`, `displayName`, `email`, `role: admin`.)
Add an `email` field to every profile, since the account menu shows it.

| Role | Can do |
|---|---|
| `super_admin` | Everything: dashboard, work tickets (assign, reply, resolve, reopen), review/publish/request changes on articles |
| `admin` | Sees all tickets, but can only work (assign to self, start progress, reply, resolve, reopen) tickets assigned to themselves; tickets assigned to others are view-only. Sees Tickets, Articles, Logout. Writes articles and submits them for review; a Super Admin must publish. Cannot edit published articles |

Admin article rules: an Admin sees only their own articles plus published ones, can edit their own drafts
(or ones with changes requested), and can never set an article to `published`. Publish `firestore.rules` again
after updating (Step 5).

## 7. Run the app
Firebase's SDK loads over the network, so serve the folder over http (opening the file directly can fail):

```
cd salin-suri
python3 -m http.server 8080
```
Open http://localhost:8080/login.html and sign in. In the Firebase console go to
Authentication → **Settings → Authorized domains** and make sure `localhost` is listed (it is by default);
add your real domain when you deploy.

## 8. Add your first data
The app starts empty. Tickets are created by the mobile app (see "How the mobile app should create tickets" below);
Articles are created in the app by Super Admins and Admins.

## 9. Deploy (optional)
```
npm i -g firebase-tools
firebase login
firebase init hosting firestore     # public dir: salin-suri, single-page app: No; keep the existing rules/indexes files
firebase deploy
```

---

## Data model

**`users/{uid}`** – `userId`, `displayName`, `email`, `role` (`super_admin` | `admin`)

**`tickets/{ticketId}`** (document ID = the ticket number, e.g. `1001`)
`number`, `category`, `status` (`Pending` | `In Progress` | `Resolved`), `title`, `description` (array of paragraphs),
`requesterId`, `requesterName`, `respondentId`, `respondentName`, `createdAt`, `resolvedAt`, `updatedAt`,
`reopened`, `reopenNote`, `reopenedAt`, `resolution` `{title, summary}`, `previousResolution`,
`messages[]` `{author, text, system, createdAt}`, `activity[]` `{text, createdAt}`

**`articles/{articleId}`** (auto ID)
`title`, `description`, `category`, `body` (HTML), `status` (`draft` | `review` | `published`),
`feedback`, `authorId`, `createdAt`, `updatedAt`, `publishedAt`

### How the mobile app should create tickets
Write to `tickets/{number}` with `requesterId` equal to the signed-in user's UID and `status: 'Pending'`
(the rules allow this). Ticket numbers must be unique; use a counter or a Cloud Function if you need strict sequencing.
The Tickets and Articles pages update live via Firestore listeners.

## Notes and limits
- The dashboard counts and category bars are now computed from your tickets .
- In offline preview mode, type `admin` as the User ID to preview the Admin role.
- Messages and activity are stored inside each ticket document (1 MiB document limit). If conversations grow large,
  move them to a `tickets/{id}/messages` subcollection.
- Each save writes the whole ticket/article; if two admins edit the same item at once, the last write wins.
- I could not test the Firebase mode from my build environment (no access to Firebase), so test the login and a ticket
  update once after setup. If something is rejected, the app shows a toast and the console shows the Firestore error code.
- Don't commit real passwords. Rotate the first admin's password after setup.

## Settings, admin accounts and activity log (super admin only)

- **Settings → Admin Management** lists the accounts in the `users` collection. *Create admin account* makes a Firebase Auth user with a random temporary password, writes `users/{uid}` (`userId`, `displayName`, `email`, `role`, `status`) and emails a password-reset link as the invitation. Make sure **Email/Password** sign-in is on and the reset email template is enabled in Authentication.
- Editing changes the name and role. The sign-in email can only be changed in the Firebase console, so that field is read-only in Firebase mode. You cannot change your own role.
- **Settings → Activity Logs** reads the new `activityLogs` collection (ticket assign/start/reply/resolve/reopen, article publish/request changes, admin account create/update). **Republish `firestore.rules`** so this collection is allowed.
