/* Salin-Suri data layer.
 * - mode "firebase": Firebase Auth + Cloud Firestore (when firebase-config.js is filled in)
 * - mode "local":    no network, nothing is saved (so the prototype still opens by double-click)
 * Loaded as a classic script; the Firebase SDK is pulled in lazily with dynamic import().
 */
(function () {
  'use strict';
  const CFG = window.FIREBASE_CONFIG || {};
  const OPT = Object.assign({ userIdDomain: 'salin-suri.app', allowedRoles: ['super_admin', 'admin'], firebaseVersion: '10.14.1' }, window.SALIN_SURI || {});
  const mode = CFG.apiKey && !/^YOUR_/.test(CFG.apiKey) ? 'firebase' : 'local';
  let fb = null, ctx = null, localSeq = 0;
  const lastSig = { t: {}, a: {} };
  const never = () => new Promise(() => {});
  function localUser() {
    let r = 'super_admin'; try { r = sessionStorage.getItem('ss_role') || r; } catch (e) {}
    return r === 'admin' ? { uid: 'local-admin', name: 'Kobe Jedediah Agno', email: 'kobeagno@gmail.com', userId: 'admin', role: 'admin' }
      : { uid: 'local-super', name: 'Hans Lee', email: 'hanslee@salin-suri.app', userId: 'hans.lee', role: 'super_admin' };
  }

  /* ---------- helpers ---------- */
  const TS = { fromMillis: n => fb ? fb.f.Timestamp.fromMillis(n) : { _ms: n, toMillis() { return n; } }, now: () => TS.fromMillis(Date.now()) };
  const ms = x => x == null ? null : typeof x.toMillis === 'function' ? x.toMillis() : x instanceof Date ? x.getTime() : typeof x === 'number' ? x : null;
  function fmt(n, dot) {
    const d = new Date(n); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}${dot ? ' · ' : ' '}${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
  }
  const sigOf = o => JSON.stringify(o, (k, v) => (k[0] === '_' ? undefined : v));

  /* ---------- Firestore <-> app shape ---------- */
  function fromTicket(id, d) {
    const created = ms(d.createdAt) || Date.now(), resolved = ms(d.resolvedAt), reopened = ms(d.reopenedAt);
    const desc = Array.isArray(d.description) ? d.description : d.description ? [d.description] : [];
    return {
      id, no: '#' + id, cat: d.category || 'Other', status: d.status || 'Pending',
      title: d.title || '', desc,
      created: fmt(created), _created: created,
      respondent: d.respondentName || '', _respondentId: d.respondentId || null,
      resolved: resolved ? fmt(resolved) : '', _resolved: resolved, _resolvedStr: resolved ? fmt(resolved) : '',
      messages: (d.messages || []).map(m => ({ who: m.author || '', at: fmt(ms(m.createdAt) || created, true), _t: ms(m.createdAt) || created, text: m.text || '', sys: !!m.system })),
      activity: (d.activity || []).map(a => ({ at: fmt(ms(a.createdAt) || created, true), _t: ms(a.createdAt) || created, text: a.text || '' })),
      resolution: d.resolution || null, prev: d.previousResolution || null,
      reopened: !!d.reopened, reopenNote: d.reopenNote || null,
      reopenAt: reopened ? fmt(reopened) : '', _reopened: reopened, _reopenStr: reopened ? fmt(reopened) : '',
      _requesterId: d.requesterId || null, _requesterName: d.requesterName || ''
    };
  }
  function toTicket(t) {
    const user = Store.user || {};
    if (t.resolved && (t._resolved == null || t.resolved !== t._resolvedStr)) { t._resolved = Date.now(); t._resolvedStr = t.resolved; }
    if (!t.resolved) t._resolved = null;
    if (t.reopenAt && (t._reopened == null || t.reopenAt !== t._reopenStr)) { t._reopened = Date.now(); t._reopenStr = t.reopenAt; }
    t._created = t._created || Date.now();
    const stamp = o => { if (o._t == null) o._t = Date.now(); return TS.fromMillis(o._t); };
    return {
      number: Number(t.id) || null, category: t.cat, status: t.status, title: t.title, description: t.desc,
      requesterId: t._requesterId || null, requesterName: t._requesterName || '',
      respondentId: t.respondent ? (t._respondentId || (t.respondent === user.name ? user.uid : null)) : null,
      respondentName: t.respondent || '',
      createdAt: TS.fromMillis(t._created),
      resolvedAt: t._resolved ? TS.fromMillis(t._resolved) : null,
      reopened: !!t.reopened, reopenNote: t.reopenNote || null, reopenedAt: t._reopened ? TS.fromMillis(t._reopened) : null,
      resolution: t.resolution || null, previousResolution: t.prev || null,
      messages: t.messages.map(m => ({ author: m.who, text: m.text, system: !!m.sys, createdAt: stamp(m) })),
      activity: t.activity.map(a => ({ text: a.text, createdAt: stamp(a) })),
      updatedAt: TS.now()
    };
  }
  function fromArticle(id, d) {
    const upd = ms(d.updatedAt) || ms(d.createdAt) || Date.now(), pub = ms(d.publishedAt);
    return {
      id, title: d.title || '', desc: d.description || '', cat: d.category || '', body: d.body || '',
      status: d.status || 'draft', feedback: d.feedback || '',
      edited: fmt(upd, true), publishedAt: pub ? fmt(pub, true) : '',
      _created: ms(d.createdAt), _updated: upd, _published: pub, _authorId: d.authorId || null, _authorName: d.authorName || ''
    };
  }
  function toArticle(a) {
    const user = Store.user || {};
    a._created = a._created || Date.now();
    if (a.status !== 'published') a._published = null; else if (!a._published) a._published = Date.now();
    return {
      title: a.title, description: a.desc, category: a.cat, body: a.body, status: a.status, feedback: a.feedback || '',
      authorId: a._authorId || user.uid || null, authorName: a._authorName || user.name || '',
      createdAt: TS.fromMillis(a._created), updatedAt: TS.now(),
      publishedAt: a._published ? TS.fromMillis(a._published) : null
    };
  }

  /* ---------- Firebase plumbing ---------- */
  async function init() {
    if (fb) return fb;
    const base = `https://www.gstatic.com/firebasejs/${OPT.firebaseVersion}/`;
    const [appM, authM, fsM] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    const app = appM.initializeApp(CFG);
    fb = { app, appM, a: authM, f: fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
    return fb;
  }
  const firstUser = () => new Promise(res => { const off = fb.a.onAuthStateChanged(fb.auth, u => { off(); res(u); }); });
  const localUsers = [
    { uid: 'local-super', name: 'Hans Lee', email: 'hanslee@salin-suri.app', role: 'super_admin', status: 'active' },
    { uid: 'local-admin', name: 'Kobe Jedediah Agno', email: 'kobeagno@salin-suri.app', role: 'admin', status: 'active' }];
  const localLogs = [];
  const userOut = d => ({ name: d.displayName || d.userId || d.email || '', email: d.email || '', role: d.role, status: d.status || 'active' });
  async function loadProfile(u) {
    const snap = await fb.f.getDoc(fb.f.doc(fb.db, 'users', u.uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return { uid: u.uid, email: u.email, userId: d.userId || '', name: d.displayName || d.userId || u.email, role: d.role };
  }
  function friendly(e) {
    const c = e && e.code || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password/.test(c)) return 'Incorrect user ID or password. Please try again.';
    if (c === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment and try again.';
    if (c === 'auth/network-request-failed') return 'Network error. Check your connection and try again.';
    if (c === 'auth/user-disabled') return 'This account has been disabled.';
    return (e && e.message) || 'Something went wrong. Please try again.';
  }
  function reconcile(arr, incoming, key) {
    const ids = new Set(incoming.map(x => x.id));
    for (let i = arr.length - 1; i >= 0; i--) if (!ids.has(arr[i].id) && lastSig[key][arr[i].id] !== undefined) { delete lastSig[key][arr[i].id]; arr.splice(i, 1); }
    incoming.forEach(n => {
      const ex = arr.find(x => x.id === n.id);
      if (ex) { Object.keys(ex).forEach(k => delete ex[k]); Object.assign(ex, n); } else arr.push(n);
      lastSig[key][n.id] = sigOf(n);
    });
    if (key === 't') arr.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
    else arr.sort((a, b) => (b._updated || 0) - (a._updated || 0));
  }
  function listen(kind) {
    return new Promise(resolve => {
      let first = true;
      fb.f.onSnapshot(fb.f.collection(fb.db, kind), snap => {
        const t = kind === 'tickets';
        reconcile(ctx[kind], snap.docs.map(d => (t ? fromTicket : fromArticle)(d.id, d.data())), t ? 't' : 'a');
        if (first) { first = false; resolve(); } else ctx.onChange && ctx.onChange({ local: snap.metadata.hasPendingWrites });
      }, err => { ctx.onError && ctx.onError(err); if (first) { first = false; resolve(); } });
    });
  }
  // Admins may only read their own articles and published ones, so they use two scoped queries.
  function listenArticlesScoped() {
    const { query, where, collection, onSnapshot } = fb.f, col = collection(fb.db, 'articles'), maps = [new Map(), new Map()];
    const push = () => { const m = new Map(); maps.forEach(x => x.forEach((v, k) => m.set(k, v))); reconcile(ctx.articles, [...m.entries()].map(([id, d]) => fromArticle(id, d)), 'a'); };
    return Promise.all([query(col, where('authorId', '==', Store.user.uid)), query(col, where('status', '==', 'published'))].map((q, i) => new Promise(resolve => {
      let first = true;
      onSnapshot(q, snap => {
        maps[i].clear(); snap.docs.forEach(d => maps[i].set(d.id, d.data())); push();
        if (first) { first = false; resolve(); } else ctx.onChange && ctx.onChange({ local: snap.metadata.hasPendingWrites });
      }, err => { ctx.onError && ctx.onError(err); if (first) { first = false; resolve(); } });
    })));
  }
  function write(kind, obj) {
    const key = kind === 'tickets' ? 't' : 'a';
    lastSig[key][obj.id] = sigOf(obj);
    const data = kind === 'tickets' ? toTicket(obj) : toArticle(obj);
    return fb.f.setDoc(fb.f.doc(fb.db, kind, obj.id), data, { merge: true }).catch(err => { delete lastSig[key][obj.id]; ctx.onError && ctx.onError(err); });
  }

  /* ---------- public API ---------- */
  const Store = {
    mode, user: null, defaultPassword: '#Salin-suri123',
    /** Start the data layer. Resolves once the first data has loaded. */
    async start(c) {
      ctx = c;
      if (mode === 'local') { Store.user = localUser(); return; }
      await init();
      const u = await firstUser();
      if (!u) { location.replace('login.html'); return never(); }
      const p = await loadProfile(u);
      if (!p || !OPT.allowedRoles.includes(p.role)) { await fb.a.signOut(fb.auth); location.replace('login.html?denied=1'); return never(); }
      Store.user = p;
      await Promise.all([listen('tickets'), p.role === 'super_admin' ? listen('articles') : listenArticlesScoped()]);
    },
    /** Save every ticket/article that changed since it was last read or saved. */
    sync() {
      if (mode !== 'firebase' || !fb || !ctx || !Store.user) return;
      ctx.tickets.forEach(t => { if (lastSig.t[t.id] !== sigOf(t)) write('tickets', t); });
      ctx.articles.forEach(a => { if (lastSig.a[a.id] !== sigOf(a)) write('articles', a); });
    },
    newId() { return fb ? fb.f.doc(fb.f.collection(fb.db, 'articles')).id : 'a' + (++localSeq); },
    async login(userId, password) {
      if (mode === 'local') {
        if (!userId || password.length < 6) throw new Error('Incorrect user ID or password. Please try again.');
        try { sessionStorage.setItem('ss_role', /^admin/i.test(userId) ? 'admin' : 'super_admin'); } catch (e) {}
        return (Store.user = localUser());
      }
      await init();
      const email = userId.includes('@') ? userId : `${userId}@${OPT.userIdDomain}`;
      let cred;
      try { cred = await fb.a.signInWithEmailAndPassword(fb.auth, email, password); } catch (e) { throw new Error(friendly(e)); }
      let p;
      try { p = await loadProfile(cred.user); }
      catch (e) { await fb.a.signOut(fb.auth); throw new Error('Signed in, but the profile could not be read (' + (e.code || e.message) + '). Publish the latest Firestore rules.'); }
      if (!p) { await fb.a.signOut(fb.auth); throw new Error('No profile found. In Firestore, create users/' + cred.user.uid + ' with a role field.'); }
      if (!OPT.allowedRoles.includes(p.role)) { await fb.a.signOut(fb.auth); throw new Error('This account\u2019s role is \u201c' + p.role + '\u201d. It must be exactly super_admin or admin.'); }
      return p;
    },
    async logout() { try { sessionStorage.removeItem('ss_role'); } catch (e) {} if (mode === 'firebase') { await init(); await fb.a.signOut(fb.auth); } },
    async changePassword(pw) {
      if (mode === 'local') return;
      await init();
      const u = fb.auth.currentUser; if (!u) throw new Error('You are signed out. Please log in again.');
      try { await fb.a.updatePassword(u, pw); }
      catch (e) {
        if (e.code === 'auth/requires-recent-login') throw new Error('For security, log out, sign in again, then change your password.');
        if (e.code === 'auth/weak-password') throw new Error('Password must be at least 6 characters.');
        throw new Error(friendly(e));
      }
    },
    async resetPassword(email) { await init(); try { await fb.a.sendPasswordResetEmail(fb.auth, email); } catch (e) { throw new Error(friendly(e)); } },
    /* ---- admin accounts (super admin only) ---- */
    async listUsers() {
      if (mode === 'local') return localUsers.slice();
      await init();
      const snap = await fb.f.getDocs(fb.f.collection(fb.db, 'users'));
      return snap.docs.map(d => ({ uid: d.id, ...userOut(d.data()) })).sort((a, b) => a.name.localeCompare(b.name));
    },
    async getUser(uid) { return (await Store.listUsers()).find(u => u.uid === uid) || null; },
    async createUser({ name, email, role }) {
      email = String(email || '').trim().toLowerCase();
      if (mode === 'local') {
        if (localUsers.some(u => u.email === email)) throw new Error('An account with this email already exists.');
        const u = { uid: 'local-' + Date.now(), name, email, role, status: 'active' }; localUsers.push(u); return u;
      }
      await init();
      // A second app instance, so creating the account does not sign the super admin out.
      const sec = fb.appM.initializeApp(CFG, 'create-' + Date.now()), sauth = fb.a.getAuth(sec);
      try {
        const tmp = Store.defaultPassword;
        let cred;
        try { cred = await fb.a.createUserWithEmailAndPassword(sauth, email, tmp); }
        catch (e) {
          if (e.code === 'auth/email-already-in-use') throw new Error('An account with this email already exists.');
          if (e.code === 'auth/invalid-email') throw new Error('Enter a valid email address.');
          throw new Error(friendly(e));
        }
        const userId = email;
        await fb.f.setDoc(fb.f.doc(fb.db, 'users', cred.user.uid), { userId, displayName: name, email, role, status: 'active', createdAt: fb.f.serverTimestamp() });
        await fb.a.signOut(sauth);
        return { uid: cred.user.uid, name, email, role, status: 'active' };
      } finally { fb.appM.deleteApp(sec).catch(() => {}); }
    },
    async updateUser(uid, { name, role, email }) {
      if (mode === 'local') { const u = localUsers.find(x => x.uid === uid); if (u) { u.name = name; u.role = role; if (email) u.email = email; } return; }
      await init();
      await fb.f.updateDoc(fb.f.doc(fb.db, 'users', uid), { displayName: name, role });
    },
    /* ---- activity log ---- */
    log(activity, module) {
      const u = Store.user; if (!u) return;
      if (mode === 'local') { localLogs.unshift({ id: 'l' + Date.now() + Math.random(), at: Date.now(), name: u.name, uid: u.uid, activity, module }); return; }
      if (!fb) return;
      fb.f.addDoc(fb.f.collection(fb.db, 'activityLogs'), { userId: u.uid, adminName: u.name, activity, module, createdAt: fb.f.serverTimestamp() }).catch(() => {});
    },
    async listLogs() {
      if (mode === 'local') return localLogs.slice();
      await init();
      const q = fb.f.query(fb.f.collection(fb.db, 'activityLogs'), fb.f.orderBy('createdAt', 'desc'), fb.f.limit(500));
      return (await fb.f.getDocs(q)).docs.map(d => { const x = d.data(); return { id: d.id, at: ms(x.createdAt) || Date.now(), name: x.adminName || '', uid: x.userId, activity: x.activity || '', module: x.module || '' }; });
    },
    _t: { fromTicket, toTicket, fromArticle, toArticle, fmt }
  };
  window.Store = Store;
})();
