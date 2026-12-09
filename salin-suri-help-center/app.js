/* Salin-Suri Support – Super Admin + user journey (tickets & articles). Plain JS, hash router. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CATS = ['Device Connection', 'Sensors & Readings', 'Filtration System', 'Hardware Issue', 'Application Issue', 'Other'];
  let ME = 'Hans Lee';
  const mine = t => !!Store.user && t._respondentId === Store.user.uid;
  const claim = t => { t.respondent = ME; t._respondentId = Store.user ? Store.user.uid : null; };
  const isSA = () => !Store.user || Store.user.role === 'super_admin';

  const now = () => {
    const d = new Date(); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)} · ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
  };
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

  /* ---------- data ---------- */
  const tickets = [];
  const T = id => tickets.find(t => t.id === id);
  const statusClass = s => ({ 'Pending': 'b-pending', 'In Progress': 'b-progress', 'Reopened': 'b-reopened', 'Resolved': 'b-resolved' }[s] || 'b-pending');
  const badge = s => `<span class="badge ${statusClass(s)}">${esc(s)}</span>`;

  const articles = [];
  const A = id => articles.find(a => a.id === id);
  const ART_LABEL = { draft: 'Draft', review: 'Under review', changes: 'Changes requested', published: 'Published', archived: 'Archived', deleted: 'Deleted' };

  /* ---------- shell helpers ---------- */
  const crumb = parts => `<div class="crumb">${parts.map(([l, h]) => h ? `<a href="${h}">${esc(l)}</a>` : esc(l)).join('  /  ')}</div>`;
  const back = (label, href) => `<a class="btn" href="${href}">${esc(label)}</a>`;
  const kv = (l, v) => `<div class="kv"><span>${esc(l)}</span><b>${esc(v)}</b></div>`;

  function openModal(html, wire) {
    const root = $('#modal-root'); const prev = document.activeElement;
    root.innerHTML = `<div class="backdrop" role="dialog" aria-modal="true"><div class="modal">${html}</div></div>`;
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', esc_); prev && prev.focus && prev.focus(); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc_);
    const first = $('.modal button', root); first && first.focus();
    wire && wire(root, close);
    return close;
  }

  /* ---------- Dashboard ---------- */
  function dashboard() {
    view.classList.add('dash');
    const c = s => tickets.filter(t => t.status === s).length;
    const DAY = 864e5, nowMs = Date.now();
    const trend = f => { const cur = tickets.filter(t => f(t) && nowMs - (t._created || 0) < 30 * DAY).length, prev = tickets.filter(t => f(t) && nowMs - (t._created || 0) >= 30 * DAY && nowMs - (t._created || 0) < 60 * DAY).length;
      return prev ? Math.round((cur - prev) / prev * 100) : cur ? 100 : 0; };
    const stat = (l, n) => `<div class="card stat"><div class="num">${n}</div><div class="lbl">${l}</div></div>`;
    const CN = ['Device Connection', 'Sensors and Readings', 'Filtration System', 'Hardware issue', 'Application issue', 'Other'];
    const norm = x => (x || '').toLowerCase().replace(/&/g, 'and').trim();
    const cats = CN.map(n => [n, tickets.filter(t => norm(t.cat) === norm(n)).length]);
    const max = Math.max(1, ...cats.map(x => x[1]));
    const tally = (list, key) => { const m = {}; list.forEach(x => { const k = key(x); if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3); };
    const solvers = tally(tickets.filter(t => t.status === 'Resolved'), t => t.respondent);
    const contribs = tally(articles.filter(a => a.status === 'published'), a => a._authorName);
    const axis = m => `<div class="axis"><span></span><div class="ticks">${[...new Set([1 / 8, 1 / 4, 1 / 2, 1].map(f => Math.max(1, Math.round(m * f))))].map(v => `<span style="left:${v / m * 100}%">${v}</span>`).join('')}</div></div>`;
    const top3 = (title, rows, empty) => { const m = Math.max(1, ...rows.map(r => r[1])); return `<section class="card top3"><h3 class="xl">${title}</h3>${rows.length ? `<div class="bars">${rows.map(([n, v]) => `<div class="bar"><span>${esc(n)}</span><i style="width:${Math.max(v / m * 100, 9)}%" title="${v}"></i></div>`).join('')}</div>${axis(m)}` : `<p class="hint" style="font-size:16px">${empty}</p>`}</section>`; };
    view.innerHTML = `
      <div class="grid cols-4">${stat('Total Tickets', tickets.length, () => true)}${stat('Pending Tickets', c('Pending'), t => t.status === 'Pending')}${stat('In Progress Tickets', c('In Progress'), t => t.status === 'In Progress')}${stat('Resolved Tickets', c('Resolved'), t => t.status === 'Resolved')}</div>
      <div class="grid" id="dash-cols">
        <section class="card"><div class="page-head" style="margin-bottom:8px"><h3 class="xl" style="margin:0">Recent Ticket</h3><a class="link" href="#/tickets">See all tickets →</a></div>
          <div class="scroll"><table class="table"><thead><tr><th>Ticket No.</th><th>Category</th><th>Date Created</th><th>Status</th></tr></thead><tbody>
          ${tickets.slice(0, 8).map(t => `<tr class="click" data-go="#/tickets/${t.id}"><td>${t.no}</td><td>${esc(t.cat)}</td><td>${esc(t.created)}</td><td>${badge(t.reopened && t.status === 'In Progress' ? 'Reopened' : t.status)}</td></tr>`).join('')}</tbody></table></div></section>
        <div class="stack">
          <section class="card"><h3 class="xl">Ticket Category</h3><div class="bars">${cats.map(([n, v]) => `<div class="bar"><span>${n}</span><i style="width:${Math.max(v / max * 100, 9)}%" title="${v}"></i></div>`).join('')}</div>${axis(max)}</section>
        </div>
      </div>
      <div class="grid" id="top-row">${top3('Top 3 Ticket Solver', solvers, 'No resolved tickets yet.')}${top3('Top 3 Article Contributor', contribs, 'No published articles yet.')}</div>`;
    if (innerWidth < 1100) { $('#dash-cols').style.gridTemplateColumns = '1fr'; $('#top-row').style.gridTemplateColumns = '1fr'; }
  }

  /* ---------- Tickets list ---------- */
  const normTitle = x => String(x || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const titleTaken = (title, selfId) => { const n = normTitle(title); return !!n && articles.some(o => o.id !== selfId && o.status !== 'deleted' && normTitle(o.title) === n); };
  const DUP = 'An article with this title already exists. Use a different title.';
  const tState = { q: '', status: '', sort: 'old', page: 1 };
  function ticketsList() {
    const per = 13;
    const filtering = !!(tState.q || tState.status);
    const hiddenForMe = t => !isSA() && (t.status === 'Resolved' || (!!t.respondent && !mine(t)));
    let rows = tickets.filter(t => (filtering || !hiddenForMe(t)) && (!tState.status || t.status === tState.status || (tState.status === 'Reopened' && t.reopened && t.status === 'In Progress')) &&
      (!tState.q || [t.no, t.cat, t.created, t.status, t.reopened && t.status === 'In Progress' ? 'Reopened' : '', t.respondent].join(' ').toLowerCase().includes(tState.q.toLowerCase())));
    rows.sort((a, b) => (tState.sort === 'new' ? 1 : -1) * (parseInt(b.id) - parseInt(a.id)));
    view.classList.add('tkl');
    const pages = Math.max(1, Math.ceil(rows.length / per)); tState.page = Math.min(tState.page, pages);
    const slice = rows.slice((tState.page - 1) * per, tState.page * per);
    view.innerHTML = `
      
      <div class="tools"><div class="search"><svg viewBox="0 0 18 18"><circle cx="8" cy="8" r="6"/><path d="m13 13 4 4"/></svg><input id="tq" placeholder="Search ticket number, date, status, respondent" value="${esc(tState.q)}" aria-label="Search tickets"></div>
        <select id="ts" aria-label="Status"><option value="">Status</option>${['Pending', 'In Progress', 'Reopened', 'Resolved'].map(s => `<option ${tState.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <select id="to" aria-label="Sort"><option value="old">Oldest First</option><option value="new" ${tState.sort === 'new' ? 'selected' : ''}>Newest First</option></select></div>
      <section class="card tk"><div class="scroll"><table class="table"><thead><tr><th>Ticket No.</th><th>Category</th><th>Date Created</th><th>Status</th><th>Respondent</th><th>Date Resolved</th></tr></thead><tbody>
      ${slice.map(t => `<tr class="click" data-go="#/tickets/${t.id}"><td>${t.no}</td><td>${esc(t.cat)}</td><td>${esc(t.created)}</td><td>${badge(t.reopened && t.status === 'In Progress' ? 'Reopened' : t.status)}</td><td>${esc(t.respondent || '--')}</td><td>${esc(t.resolved || '--')}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted)">No tickets match your search.</td></tr>'}</tbody></table></div></section>
      <div class="pager"><span>Showing ${rows.length ? (tState.page - 1) * per + 1 : 0}–${Math.min(tState.page * per, rows.length)} of ${rows.length} tickets</span>
        <div><button data-p="1" ${tState.page === 1 ? 'disabled' : ''}>First</button><button data-p="${tState.page - 1}" ${tState.page === 1 ? 'disabled' : ''}>Previous</button>
        ${Array.from({ length: pages }, (_, i) => `<button data-p="${i + 1}" class="${i + 1 === tState.page ? 'on' : ''}">${i + 1}</button>`).join('')}
        <button data-p="${tState.page + 1}" ${tState.page === pages ? 'disabled' : ''}>Next</button><button data-p="${pages}" ${tState.page === pages ? 'disabled' : ''}>Last</button></div></div>`;
    $('#tq').oninput = e => { tState.q = e.target.value; tState.page = 1; const p = e.target.selectionStart; ticketsList(); const i = $('#tq'); i.focus(); i.setSelectionRange(p, p); };
    $('#ts').onchange = e => { tState.status = e.target.value; tState.page = 1; ticketsList(); };
    $('#to').onchange = e => { tState.sort = e.target.value; ticketsList(); };
    view.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { tState.page = +b.dataset.p; ticketsList(); });
  }

  /* ---------- Ticket detail ---------- */
  function ticketDetail(id) {
    const t = T(id); if (!t) return notFound();
    const st = t.status, resolved = st === 'Resolved';
    const label = resolved ? 'Resolved' : st === 'Reopened' || (t.reopened && st === 'In Progress') ? 'Reopened' : st;
    const guideCard = `<section class="card"><h3>Related guide</h3><p class="gt">Reconnect your Salin-Suri device</p><p style="color:var(--muted);margin-bottom:18px;line-height:1.4">Share connection troubleshooting steps with the requester.</p><a class="btn block ${st === 'Pending' && !t.respondent ? 'primary' : ''}" href="#/articles/a1/view-live">View guide</a></section>`;
    const locked = !isSA() && !!t.respondent && !mine(t);
    const actions = locked ? `<div class="btn block" style="cursor:default">Assigned to ${esc(t.respondent)}</div>` : st === 'Pending' && !t.respondent
      ? `<button class="btn block" data-act="assign">Assign to me</button><button class="btn primary block" data-act="start">Start progress</button>`
      : st === 'Pending'
        ? `<div class="btn block" style="cursor:default">Assigned to ${esc(t.respondent)}</div><button class="btn primary block" data-act="start">Start progress</button>`
        : resolved
          ? `<div class="btn block" style="cursor:default">Assigned to ${esc(t.respondent)}</div><a class="btn primary block" href="#/tickets/${t.id}/reopen">Reopen ticket</a>`
          : `<div class="btn block" style="cursor:default">Assigned to ${esc(t.respondent)}</div><a class="btn primary block" href="#/tickets/${t.id}/resolve">Mark as resolved</a>`;
    const composer = locked ? `<p class="hint">This ticket is assigned to ${esc(t.respondent)}. You can view it but not change it.</p>` : !isSA() && !t.respondent ? `<p class="hint">Assign this ticket to yourself to reply to the requester.</p>` : resolved
      ? `<p class="hint">This ticket is resolved. Reopen it to continue the conversation.</p>`
      : `<div class="label">Reply to requester</div><div class="field"><textarea id="reply" placeholder="Write a reply with the next troubleshooting step…" aria-label="Reply"></textarea></div>
        <div class="save-row"><span>Your reply will be visible to the requester.</span><button class="btn primary" data-act="send" style="min-width:180px">Send reply</button></div>`;
    view.innerHTML = `${crumb([['Tickets', '#/tickets'], [t.no, ''], ...(st === 'Pending' ? [] : [[label, '']])])}
      <div class="page-head"><h2>${t.status === 'Pending' ? 'Ticket details' : resolved ? 'Ticket resolved' : label === 'Reopened' ? 'Ticket reopened' : 'Ticket in progress'}</h2><a class="btn primary" href="#/tickets">Back to tickets</a></div>
      <div class="grid cols-main"><div class="stack">
        <section class="card"><div class="page-head" style="margin-bottom:10px"><b class="tk-no">TICKET ${t.no}</b>${badge(label)}</div>
          <h3 class="xl tt">${esc(t.title)}</h3><p class="meta-line">${esc(t.cat)}  •  Created ${esc(t.created.replace(' ', ' at '))}</p>
          <div class="desc"><h3>Description</h3>${t.desc.map(p => `<p>${esc(p)}</p>`).join('')}</div></section>
        <section class="card"><div class="page-head" style="margin-bottom:16px"><h3 class="xl" style="margin:0">Conversation</h3><span style="color:var(--muted)">${t.messages.length} message${t.messages.length > 1 ? 's' : ''}</span></div>
          ${t.messages.map(m => `<div class="msg ${m.sys ? 'sys' : m.who.includes('Support') ? 'staff' : ''}"><div class="meta"><span>${esc(m.who)}</span><time>${esc(m.at)}</time></div><p>${esc(m.text)}</p></div>`).join('')}${composer}</section>
        ${resolved && t.resolution ? `<section class="card"><h3 class="xl">Resolution summary</h3><p class="rs">${esc(t.resolution.title)}</p><p style="color:var(--muted);line-height:1.5;margin-bottom:14px">${esc(t.resolution.summary)}</p><small style="color:var(--muted)">Resolved by ${esc(t.respondent)} · ${esc(t.resolved)}</small></section>` : ''}
      </div><div class="stack">
        <section class="card"><h3 class="xl h24">Ticket information</h3>${kv('Category', t.cat)}${kv('Date created', t.created)}${kv('Respondent', t.respondent || 'Unassigned')}${kv(t.reopened ? 'Previously resolved' : 'Date resolved', t.resolved || 'Not resolved')}${t.reopenAt ? kv('Reopened on', t.reopenAt) : ''}<div class="stack" style="gap:12px">${actions}</div></section>
        ${guideCard}
        <section class="card"><h3 class="xl h22">Activity</h3><ul class="timeline">${[...t.activity].reverse().map(a => `<li><time>${esc(a.at)}</time>${esc(a.text)}</li>`).join('')}</ul>${st === 'Pending' && !t.respondent ? '<p class="hint" style="margin-top:14px">Waiting for a respondent to pick up this ticket.</p>' : ''}</section>
      </div></div>`;
    view.classList.add('td');
    view.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'assign') { Store.log(`Assigned ticket #${t.no}`, 'Ticket'); claim(t); t.activity.push({ at: now(), text: `${ME} assigned the ticket` }); toast('Ticket assigned to you'); ticketDetail(id); }
      if (a === 'start') { Store.log(`Updated ticket #${t.no} status to In Progress`, 'Ticket'); if (!t.respondent) { claim(t); t.activity.push({ at: now(), text: `${ME} assigned the ticket` }); } t.status = 'In Progress'; t.activity.push({ at: now(), text: `${ME} started progress` }); toast('Progress started'); ticketDetail(id); }
      if (a === 'send') {
        const v = $('#reply').value.trim(); if (!v) { $('#reply').focus(); return toast('Write a reply first'); } Store.log(`Sent a ticket reply (#${t.no})`, 'Ticket');
        t.messages.push({ who: `${ME} · Support`, at: now(), text: v }); t.activity.push({ at: now(), text: 'Troubleshooting reply sent' });
        if (t.status === 'Pending') { if (!t.respondent) { claim(t); t.activity.push({ at: now(), text: `${ME} assigned the ticket` }); } t.status = 'In Progress'; t.activity.push({ at: now(), text: `${ME} started progress` }); Store.log(`Updated ticket #${t.no} status to In Progress`, 'Ticket'); } ticketDetail(id);
      }
    });
  }
  function resolveForm(id) {
    const t = T(id); if (!t) return notFound();
    view.innerHTML = `${crumb([['Tickets', '#/tickets'], [t.no, `#/tickets/${t.id}`], [t.reopened ? 'Resolve ticket' : 'Resolve ticket', '']])}
      <div class="page-head"><h2>Resolve ticket</h2>${back('Back to ticket', '#/tickets/' + t.id)}</div>
      <div class="grid cols-main"><form class="card" id="rf" novalidate><h3 class="xl">Confirm the resolution</h3>
        <p class="sub" style="color:var(--muted);font-size:18px;margin-bottom:24px">${t.reopened ? 'This ticket was reopened. Record how the recurring connection issue was fixed.' : 'Record how this issue was fixed.'}</p>
        <div class="field" id="f1"><label for="rt">Resolution title *</label><input id="rt" placeholder="Add a short description of the fix"><div class="err" hidden>Add a resolution title.</div></div>
        <div class="field" id="f2"><label for="rs">Resolution summary *</label><textarea id="rs" placeholder="Describe what changed, the troubleshooting steps taken, and anything the requester should know."></textarea><p class="hint">Required. This summary will be added to the conversation and ticket history.</p><div class="err" hidden>Add a resolution summary.</div></div>
        <div class="note"><b>Respondent</b><p style="font-size:20px;color:var(--text)">${esc(t.respondent || ME)}</p><p>${esc(t.respondent || ME)} will be recorded as the respondent who resolved this ticket.</p></div>
        <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:24px"><a class="btn" href="#/tickets/${t.id}">Cancel</a><button class="btn primary" type="submit">Mark as resolved</button></div></form>
        <aside class="stack"><section class="card"><div class="page-head" style="margin-bottom:10px"><b>TICKET ${t.no}</b>${badge('In Progress')}</div><p style="font-size:22px;font-weight:500;margin-bottom:10px">${esc(t.title)}</p><p style="color:var(--muted)">${esc(t.cat)}  •  Created ${esc(t.created.replace(' ', ' at '))}</p></section>
        ${t.reopenNote ? `<section class="card"><h3>Latest reopening</h3><p style="color:var(--muted);margin-bottom:8px">${esc(t.reopenAt)}</p><p style="line-height:1.5">${esc(t.reopenNote)}</p><small style="color:var(--muted);display:block;margin-top:12px">Reopened by ${esc(t.respondent)}</small></section>` : ''}
        ${t.prev ? `<section class="card"><h3>Previous resolution</h3><p style="font-size:20px;font-weight:500;margin-bottom:8px">${esc(t.prev.title)}</p><p style="color:var(--muted);line-height:1.5">${esc(t.prev.summary)}</p></section>` : ''}</aside></div>`;
    $('#rf').onsubmit = e => {
      e.preventDefault(); let ok = true;
      [['rt', 'f1'], ['rs', 'f2']].forEach(([i, f]) => { const bad = !$('#' + i).value.trim(); $('#' + f).classList.toggle('invalid', bad); $('#' + f + ' .err').hidden = !bad; ok = ok && !bad; });
      if (!ok) return;
      const title = $('#rt').value.trim(), summary = $('#rs').value.trim(), at = now();
      Store.log(`Updated ticket #${t.no} status to Resolved`, 'Ticket'); t.resolution = { title, summary }; t.status = 'Resolved'; t.resolved = at.replace(' · ', ' '); if (!t.respondent) claim(t);
      t.messages.push({ who: 'Ticket requester', at, text: 'That worked! Thank you.' });
      t.activity.push({ at, text: 'Requester confirmed the fix' }, { at, text: `${t.respondent} resolved the ticket` });
      toast('Ticket marked as resolved'); location.hash = '#/tickets/' + t.id;
    };
  }
  function reopenForm(id) {
    const t = T(id); if (!t) return notFound();
    view.innerHTML = `${crumb([['Tickets', '#/tickets'], [t.no, `#/tickets/${t.id}`], ['Reopen ticket', '']])}
      <div class="page-head"><h2>Reopen ticket</h2>${back('Back to ticket', '#/tickets/' + t.id)}</div>
      <div class="grid cols-main"><form class="card" id="of" novalidate><h3 class="xl">Tell us what happened</h3><p style="color:var(--muted);font-size:18px;margin-bottom:24px">Use this ticket if the same connection issue has returned.</p>
        <div class="field"><label for="rr">Reason for reopening *</label><select id="rr"><option>The same issue has returned</option><option>The fix did not fully work</option><option>The requester needs more help</option></select></div>
        <div class="field" id="of2"><label for="rn">What changed? *</label><textarea id="rn" placeholder="The requester reports that the device connected yesterday, but is offline again today."></textarea><p class="hint">This note will be added to the ticket conversation.</p><div class="err" hidden>Describe what changed.</div></div>
        <div class="note"><b>Respondent</b><p style="font-size:20px;color:var(--text)">${esc(t.respondent)}</p><p>The current respondent will continue handling this request.</p></div>
        <div class="note"><b>What happens next</b><p>The ticket returns to In progress. Its previous resolution stays on record.</p></div>
        <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:24px"><a class="btn" href="#/tickets/${t.id}">Cancel</a><button class="btn primary" type="submit">Reopen ticket</button></div></form>
        <aside class="stack"><section class="card"><div class="page-head" style="margin-bottom:10px"><b>TICKET ${t.no}</b>${badge('Resolved')}</div><p style="font-size:22px;font-weight:500;margin-bottom:10px">${esc(t.title)}</p><p style="color:var(--muted)">${esc(t.cat)}  •  Created ${esc(t.created.replace(' ', ' at '))}</p></section>
        ${t.resolution ? `<section class="card"><h3>Previous resolution</h3><p style="font-size:20px;font-weight:500;margin-bottom:8px">${esc(t.resolution.title)}</p><p style="color:var(--muted);line-height:1.5">${esc(t.resolution.summary)}</p><small style="color:var(--muted);display:block;margin-top:12px">Resolved by ${esc(t.respondent)} · ${esc(t.resolved)}</small></section>` : ''}</aside></div>`;
    $('#of').onsubmit = e => {
      e.preventDefault(); const v = $('#rn').value.trim();
      $('#of2').classList.toggle('invalid', !v); $('#of2 .err').hidden = !!v; if (!v) return;
      const at = now();
      Store.log(`Reopened ticket #${t.no}`, 'Ticket'); t.prev = t.resolution; t.reopened = true; t.reopenNote = v; t.reopenAt = at.replace(' · ', ' '); t.status = 'Reopened'; t.resolution = null;
      t.messages.push({ who: `${t.respondent} · Reopening note`, at, text: v, sys: true });
      t.activity.push({ at, text: `${t.respondent} reopened the ticket` });
      toast('Ticket reopened'); location.hash = '#/tickets/' + t.id;
    };
  }

  /* ---------- Articles hub & lists ---------- */
  const ico = {
    pending: "<svg viewBox=\"0 0 40 46\" fill=\"#76CE98\" stroke=\"none\"><path d=\"M28.88 24.09C22.75 24.09 17.77 29.00 17.77 35.04C17.77 41.09 22.75 46 28.88 46C35.02 46 40 41.09 40 35.04C40 29.00 35.02 24.09 28.88 24.09ZM32.55 40.19L27.77 35.48V28.47H30V34.58L34.11 38.64L32.55 40.19ZM31.11 4.38H24.04C23.11 1.84 20.66 0 17.77 0C14.88 0 12.44 1.84 11.51 4.38H4.44C2 4.38 0 6.35 0 8.76V41.61C0 44.02 2 46 4.44 46H18.02C16.70 44.74 15.63 43.25 14.86 41.61H4.44V8.76H8.88V15.33H26.66V8.76H31.11V19.88C32.68 20.10 34.17 20.56 35.55 21.20V8.76C35.55 6.35 33.55 4.38 31.11 4.38ZM17.77 8.76C16.55 8.76 15.55 7.77 15.55 6.57C15.55 5.36 16.55 4.38 17.77 4.38C19 4.38 20 5.36 20 6.57C20 7.77 19 8.76 17.77 8.76Z\"/></svg>",
    draft: "<svg viewBox=\"0 0 39 44\" fill=\"none\" stroke=\"#76CE98\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.0076 42.4846H7.03845C5.56956 42.4846 4.16083 41.9011 3.12217 40.8624C2.08351 39.8238 1.5 38.415 1.5 36.9462V7.03846C1.5 5.56957 2.08351 4.16084 3.12217 3.12218C4.16083 2.08351 5.56956 1.5 7.03845 1.5H21.4384L33.623 13.6846V21.4385\"/><path d=\"M21.4385 1.5V9.25385C21.4385 10.429 21.9053 11.5559 22.7362 12.3869C23.5672 13.2178 24.6941 13.6846 25.8692 13.6846H33.6231M9.25391 22.5462H18.1154M22.5462 42.4846L23.6539 37.5L33.0692 28.0846C33.6025 27.6847 34.2621 27.4905 34.9271 27.5377C35.592 27.585 36.2175 27.8705 36.6889 28.3419C37.1602 28.8132 37.4458 29.4388 37.493 30.1037C37.5403 30.7686 37.3461 31.4283 36.9461 31.9615L27.5308 41.3769L22.5462 42.4846Z\"/></svg>",
    mine: "<svg viewBox=\"0 0 39 44\" fill=\"none\" stroke=\"#76CE98\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.0076 42.4846H7.03845C5.56956 42.4846 4.16083 41.9011 3.12217 40.8624C2.08351 39.8238 1.5 38.415 1.5 36.9462V7.03846C1.5 5.56957 2.08351 4.16084 3.12217 3.12218C4.16083 2.08351 5.56956 1.5 7.03845 1.5H21.4384L33.623 13.6846V21.4385\"/><path d=\"M21.4385 1.5V9.25385C21.4385 10.429 21.9053 11.5559 22.7362 12.3869C23.5672 13.2178 24.6941 13.6846 25.8692 13.6846H33.6231M9.25391 22.5462H18.1154M22.5462 42.4846L23.6539 37.5L33.0692 28.0846C33.6025 27.6847 34.2621 27.4905 34.9271 27.5377C35.592 27.585 36.2175 27.8705 36.6889 28.3419C37.1602 28.8132 37.4458 29.4388 37.493 30.1037C37.5403 30.7686 37.3461 31.4283 36.9461 31.9615L27.5308 41.3769L22.5462 42.4846Z\"/></svg>",
    pub: "<svg viewBox=\"0 0 40 48\" fill=\"none\" stroke=\"#76CE98\" stroke-width=\"3\" stroke-miterlimit=\"3.5\" stroke-linecap=\"square\"><path d=\"M22.7461 37.5L27.4674 42.2213L37.5002 32.1885\"/><path d=\"M22.7459 1.5V13.3033H34.5492M23.5556 46.3525H6.22131C3.5 46.3525 1.5 44.3 1.5 41.6311V6.22131C1.5 3.5 3.5 1.5 6.22131 1.5H22.7459L34.5492 13.3033V28.14M9.76229 22.7459H26.2869M9.76229 32.1885H18.0246\"/></svg>",
    guide: "<svg viewBox=\"0 0 44 36\" fill=\"#76CE98\" stroke=\"none\"><path d=\"M2.75 5.30C5.18 4.29 8.67 3.19 12.06 2.85C15.72 2.48 18.82 3.02 20.62 4.92V31.69C18.05 30.23 14.79 30.03 11.78 30.34C8.54 30.67 5.27 31.60 2.75 32.56V5.30ZM23.37 4.92C25.17 3.02 28.27 2.48 31.93 2.85C35.32 3.19 38.81 4.29 41.25 5.30V32.56C38.72 31.60 35.45 30.66 32.21 30.34C29.20 30.03 25.94 30.23 23.37 31.69V4.92ZM22 2.43C19.29 0.11 15.36 -0.23 11.78 0.12C7.62 0.54 3.42 1.96 0.80 3.15C0.56 3.26 0.36 3.44 0.21 3.66C0.07 3.88 7.30e-05 4.14 0 4.40L0 34.62C6.36e-05 34.85 0.05 35.08 0.16 35.28C0.27 35.48 0.43 35.65 0.63 35.78C0.82 35.90 1.04 35.97 1.27 35.99C1.50 36.01 1.73 35.97 1.94 35.87C4.36 34.77 8.27 33.45 12.06 33.07C15.93 32.68 19.18 33.31 20.92 35.48C21.05 35.64 21.21 35.77 21.40 35.86C21.59 35.95 21.79 35.99 22 35.99C22.20 35.99 22.40 35.95 22.59 35.86C22.78 35.77 22.94 35.64 23.07 35.48C24.81 33.31 28.06 32.68 31.93 33.07C35.72 33.45 39.63 34.77 42.05 35.87C42.26 35.97 42.49 36.01 42.72 35.99C42.95 35.97 43.17 35.90 43.36 35.78C43.56 35.65 43.72 35.48 43.83 35.28C43.94 35.08 43.99 34.85 44 34.62V4.40C43.99 4.14 43.92 3.88 43.78 3.66C43.63 3.44 43.43 3.26 43.19 3.15C40.57 1.96 36.37 0.54 32.21 0.12C28.63 -0.23 24.70 0.11 22 2.43Z\"/></svg>",
    arch: "<svg viewBox=\"0 0 36 32\" fill=\"#76CE98\" stroke=\"none\"><path d=\"M0 2.28C0 1.67 0.23 1.09 0.65 0.66C1.08 0.24 1.65 0 2.25 0H33.75C34.34 0 34.91 0.24 35.34 0.66C35.76 1.09 36 1.67 36 2.28V6.85C36 7.46 35.76 8.04 35.34 8.47C34.91 8.90 34.34 9.14 33.75 9.14V26.28C33.75 27.80 33.15 29.25 32.10 30.32C31.04 31.39 29.61 32 28.12 32H7.87C6.38 32 4.95 31.39 3.89 30.32C2.84 29.25 2.25 27.80 2.25 26.28V9.14C1.65 9.14 1.08 8.90 0.65 8.47C0.23 8.04 0 7.46 0 6.85V2.28ZM4.5 9.14V26.28C4.5 27.19 4.85 28.06 5.48 28.71C6.12 29.35 6.97 29.71 7.87 29.71H28.12C29.02 29.71 29.87 29.35 30.51 28.71C31.14 28.06 31.5 27.19 31.5 26.28V9.14H4.5ZM33.75 2.28H2.25V6.85H33.75V2.28ZM11.25 14.85C11.25 14.55 11.36 14.26 11.57 14.04C11.79 13.83 12.07 13.71 12.37 13.71H23.62C23.92 13.71 24.20 13.83 24.42 14.04C24.63 14.26 24.75 14.55 24.75 14.85C24.75 15.16 24.63 15.45 24.42 15.66C24.20 15.87 23.92 16 23.62 16H12.37C12.07 16 11.79 15.87 11.57 15.66C11.36 15.45 11.25 15.16 11.25 14.85Z\"/></svg>",
    del: "<svg viewBox=\"0 0 48 48\" fill=\"#76CE98\" stroke=\"none\"><path d=\"M16.875 8.625H16.5C16.7063 8.625 16.875 8.45625 16.875 8.25V8.625ZM16.875 8.625H31.125V8.25C31.125 8.45625 31.2938 8.625 31.5 8.625H31.125V12H34.5V8.25C34.5 6.59531 33.1547 5.25 31.5 5.25H16.5C14.8453 5.25 13.5 6.59531 13.5 8.25V12H16.875V8.625ZM40.5 12H7.5C6.67031 12 6 12.6703 6 13.5V15C6 15.2063 6.16875 15.375 6.375 15.375H9.20625L10.3641 39.8906C10.4391 41.4891 11.7609 42.75 13.3594 42.75H34.6406C36.2437 42.75 37.5609 41.4938 37.6359 39.8906L38.7937 15.375H41.625C41.8312 15.375 42 15.2063 42 15V13.5C42 12.6703 41.3297 12 40.5 12ZM34.2797 39.375H13.7203L12.5859 15.375H35.4141L34.2797 39.375Z\"/></svg>"
  };
  const HUB = [
    ['Pending Articles', 'pending', ico.pending, 'This module contains guide articles that are waiting to be approved by the super admin', 'pending'],
    ['Draft Articles', 'draft', ico.draft, 'This module contains guide articles that are still on-draft', 'drafts'],
    ['My Articles', 'mine', ico.mine, 'This module contains guide articles that are on-draft, approved and published', 'mine'],
    ['Published Articles', 'published', ico.pub, 'This module contains guide articles that is visible to the users', 'published'],
    ['Guide Articles', 'guide', ico.guide, 'This module contains guide articles for users and prototype guide', 'guide'],
    ['Deleted Articles', 'deleted', ico.del, 'This module contains guide articles that are still on-draft or waiting to be approved', 'deleted'],
    ['Archive Articles', 'archived', ico.arch, 'This module contains guide articles that are put under archived', 'archived']
  ];
  const kindFilter = { pending: a => a.status === 'review', drafts: a => ['draft', 'changes'].includes(a.status), published: a => a.status === 'published', mine: a => a.status !== 'deleted' && a.status !== 'archived', guide: a => a.status !== 'deleted', deleted: a => a.status === 'deleted', archived: a => a.status === 'archived' };
  // Super Admin sees everything; Admin sees only their own articles plus published ones.
  const own = a => !!Store.user && a._authorId === Store.user.uid;
  const kf = k => isSA() ? kindFilter[k] : (k === 'published' || k === 'guide') ? (a => a.status === 'published') : (a => kindFilter[k](a) && own(a));
  const ORDER = { sa: ['pending', 'mine', 'drafts', 'guide', 'published', 'archived', 'deleted'], ad: ['drafts', 'mine', 'published', 'guide', 'deleted', 'archived'] };
  const hubList = () => ORDER[isSA() ? 'sa' : 'ad'].map(k => { const h = HUB.find(x => x[4] === k); return k === 'deleted' && isSA() ? [h[0], h[1], h[2], 'This module contains guide articles that are deleted', k] : h; });
  function articlesHub() {
    const n = k => articles.filter(kf(k)).length;
    view.innerHTML = `
      <div class="hub">${hubList().map(([name, , svg, d, k]) => `<a class="card" href="#/articles/list/${k}"><div class="head">${svg}<h3>${name}</h3></div><p>${d}</p></a>`).join('')}</div>`;
  }
  const lState = { q: '', cat: '', sort: 'new', page: 1 };
  function articleList(kind) {
    const meta = hubList().find(h => h[4] === kind); if (!meta) return notFound();
    const all = articles.filter(kf(kind));
    const rows = all.filter(a => (!lState.cat || a.cat === lState.cat) && (!lState.q || (a.title + ' ' + a.desc + ' ' + a.cat).toLowerCase().includes(lState.q.toLowerCase())));
    if (lState.sort === 'old') rows.reverse();
    const per = 10, pages = Math.max(1, Math.ceil(rows.length / per)); lState.page = Math.min(lState.page || 1, pages);
    const pageRows = rows.slice((lState.page - 1) * per, lState.page * per);
    const filtered = lState.q || lState.cat;
    let body;
    if (!all.length && kind === 'pending') body = `<div class="empty"><h3>Nothing waiting for approval</h3><p>Articles that admins submit for review will appear here.</p></div>`;
    else if (!all.length) body = `<div class="empty"><h3>Your next helpful guide starts here</h3><p>There are no ${meta[0].toLowerCase()} yet. Create an article, save your progress, and submit it when it’s ready.</p><a class="btn primary" href="#/articles/new">Create your first article</a></div>`;
    else if (!rows.length) body = `<div class="empty"><h3>No drafts found</h3><p>No articles match “${esc(lState.q)}”. Try another keyword or clear your filters.</p><button class="btn primary" id="clr">Clear search and filters</button></div>`;
    else body = `<div class="scroll"><table class="table"><thead><tr><th>Article</th><th>Category</th><th>Last edited</th>${kind === 'drafts' ? '' : '<th>Status</th>'}<th>Action</th></tr></thead><tbody>${pageRows.map(a => `<tr class="click" data-go="${a.status === 'draft' || a.status === 'changes' ? `#/articles/${a.id}/edit` : a.status === 'review' ? `#/articles/${a.id}/review` : `#/articles/${a.id}/view`}"><td>${esc(a.title)}<small>${esc(a.desc)}</small></td><td>${esc(a.cat)}</td><td>${esc(a.edited)}</td>${kind === 'drafts' ? '' : `<td><span class="badge b-${a.status}">${ART_LABEL[a.status]}</span></td>`}<td style="color:var(--accent)">${a.status === 'draft' || a.status === 'changes' ? 'Edit draft →' : a.status === 'review' ? 'Review →' : 'View →'}</td></tr>`).join('')}</tbody></table></div>`;
    view.innerHTML = `${crumb([['Articles', '#/articles'], [meta[0], '']])}
      <div class="page-head"><div><h2>${meta[0]}</h2><p class="sub">${kind === 'drafts' ? 'Continue writing and submit articles for review. Drafts are only visible to the support team.' : esc(meta[3])}</p></div><a class="btn primary"${['pending', 'archived', 'deleted'].includes(kind) ? ' style="display:none"' : ''} href="${kind === 'guide' && isSA() ? '#/articles/guide/new' : '#/articles/new'}">${kind === 'guide' && isSA() ? 'Create guide article' : 'Create article'}</a></div>
      <div class="tools"><div class="search"><svg viewBox="0 0 18 18"><circle cx="8" cy="8" r="6"/><path d="m13 13 4 4"/></svg><input id="lq" placeholder="Search article, category" value="${esc(lState.q)}" aria-label="Search articles"></div>
        <select id="lc" aria-label="Category"><option value="">Category</option>${CATS.map(c => `<option ${lState.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        <select id="ls" aria-label="Sort"><option value="new">Newest First</option><option value="old" ${lState.sort === 'old' ? 'selected' : ''}>Oldest First</option></select></div>
      <section class="card" style="padding:${all.length && rows.length ? '8px' : '24px'}">${body}</section>
      ${rows.length ? `<div class="pager"><span>Showing ${(lState.page - 1) * per + 1}–${Math.min(lState.page * per, rows.length)} of ${rows.length} articles</span><div><button data-lp="1" ${lState.page === 1 ? 'disabled' : ''}>First</button><button data-lp="${lState.page - 1}" ${lState.page === 1 ? 'disabled' : ''}>Previous</button>${Array.from({ length: pages }, (_, i) => `<button data-lp="${i + 1}" class="${i + 1 === lState.page ? 'on' : ''}">${i + 1}</button>`).join('')}<button data-lp="${lState.page + 1}" ${lState.page === pages ? 'disabled' : ''}>Next</button><button data-lp="${pages}" ${lState.page === pages ? 'disabled' : ''}>Last</button></div></div>` : ''}`;
    $('#lq').oninput = e => { lState.q = e.target.value; lState.page = 1; const p = e.target.selectionStart; articleList(kind); const i = $('#lq'); i.focus(); i.setSelectionRange(p, p); };
    $('#lc').onchange = e => { lState.cat = e.target.value; lState.page = 1; articleList(kind); };
    $('#ls').onchange = e => { lState.sort = e.target.value; articleList(kind); };
    view.querySelectorAll('[data-lp]').forEach(b => b.onclick = () => { lState.page = +b.dataset.lp; articleList(kind); });
    const c = $('#clr'); if (c) c.onclick = () => { lState.q = ''; lState.cat = ''; articleList(kind); };
  }

  /* ---------- Article editor ---------- */
  let draftNew = null, failSave = false;
  function editor(id) {
    if (id !== 'new' && !isSA()) { const x = A(id); if (!x || !own(x) || !['draft', 'changes'].includes(x.status)) { location.replace('#/articles/' + id + '/view'); return; } }
    let a = id === 'new' ? (draftNew || (draftNew = { id: 'new', title: '', desc: '', cat: '', body: '', status: 'draft', feedback: '', edited: '' })) : A(id);
    if (!a) return notFound();
    if (a.status === 'review' || a.status === 'published') return location.hash = `#/articles/${a.id}/view`;
    const isNew = id === 'new', changes = a.status === 'changes';
    let dirty = false, state = isNew ? 'Not saved yet' : changes ? 'Requested changes added' : 'All changes saved', cls = '', showErr = false, failed = false;
    const checks = () => [['Clear, descriptive title', $('#at').value.trim().length > 3], ['Category selected', !!$('#ac').value], ['Troubleshooting steps added', $('#ab').textContent.trim().length > 20]];
    view.innerHTML = `${crumb([['Articles', '#/articles'], ['Draft Articles', '#/articles/list/drafts'], [isNew ? 'Create article' : changes ? 'Revise article' : 'Edit draft', '']])}
      <div class="page-head"><h2>${isNew ? 'Create article' : changes ? 'Revise article' : 'Edit draft'}</h2><button class="btn" id="bk">Back to drafts</button></div>
      <div class="grid cols-main"><section class="card"><div class="page-head" style="margin-bottom:16px"><h3 class="xl" style="margin:0">Article content</h3><span class="status-line" id="st" aria-live="polite"></span></div>
        <div id="fail" class="banner" hidden>I couldn’t save your changes. Check your connection and try again.</div>
        <div class="field" id="ft"><label for="at">Article title *</label><input id="at" placeholder="Enter an article title" value="${esc(a.title)}"><div class="err" hidden>Enter a title before submitting.</div></div>
        <div class="field" id="fd"><label for="ad">Short description *</label><input id="ad" placeholder="Summarize what this guide will help users do…" value="${esc(a.desc)}"><div class="err" hidden>Add a short description before submitting.</div></div>
        <div class="field" id="fb"><label>Guide content *</label><div class="rte"><div class="rte-bar" role="toolbar"><button type="button" data-c="bold"><b>B</b></button><button type="button" data-c="italic"><i>I</i></button><button type="button" data-c="insertUnorderedList">• List</button><button type="button" data-c="insertOrderedList">1. List</button><button type="button" data-c="link">Link</button></div>
          <div class="rte-body" id="ab" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Write your guide here. Include clear troubleshooting steps and a next step if the problem continues.">${a.body}</div></div><div class="err" hidden>Add guide content and choose a category to continue.</div></div>
        <div class="save-row"><span>Only the support team can see drafts.</span><span style="display:flex;gap:12px;align-items:center"><label style="font-size:13px"><input type="checkbox" id="sf"> Demo: fail next save</label><button class="btn" id="sv">Save draft</button></span></div></section>
      <aside class="stack"><section class="card"><h3 class="xl" style="font-size:28px">Article settings</h3>${kv('Status', ART_LABEL[a.status])}<div class="field" id="fc"><label for="ac">Category *</label><select id="ac"><option value="">Select a category</option>${CATS.map(c => `<option ${a.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select><div class="err" hidden>Choose a category.</div></div>${kv('Visibility', 'Not visible to users')}</section>
        <section class="card"><h3 class="xl" style="font-size:28px">Ready for review?</h3><ul class="check" id="ck"></ul><div class="stack" style="gap:12px"><button class="btn block" id="pv">Preview article</button><button class="btn primary block" id="sb">${changes ? 'Resubmit for review' : 'Submit for review'}</button></div><p class="hint" style="margin-top:14px">A reviewer must publish the guide before users can see it.</p></section>
        ${changes ? `<section class="card"><h3 class="xl" style="font-size:28px">Reviewer feedback</h3><p style="line-height:1.5">${esc(a.feedback)}</p></section>` : ''}
        ${!isNew && !changes ? `<section class="card"><h3 class="xl" style="font-size:28px">Manage draft</h3><p style="color:var(--muted);line-height:1.5;margin-bottom:16px">Move this article to Deleted Articles if it is no longer needed.</p><button class="btn danger" id="dl">Delete draft</button></section>` : ''}</aside></div>`;
    const render = () => { const s = $('#st'); s.textContent = state; s.className = 'status-line ' + cls; $('#fail').hidden = !failed; $('#sv').textContent = failed ? 'Retry save' : 'Save draft';
      $('#ck').innerHTML = checks().map(([l, ok]) => `<li class="${ok ? 'done' : ''}">${l}</li>`).join(''); };
    const read = () => { a.title = $('#at').value.trim(); a.desc = $('#ad').value.trim(); a.cat = $('#ac').value; a.body = $('#ab').innerHTML.trim(); };
    const touch = () => { dirty = true; failed = false; state = 'Unsaved changes'; cls = 'warn'; render(); };
    ['at', 'ad', 'ac'].forEach(i => $('#' + i).addEventListener('input', touch)); $('#ab').addEventListener('input', touch);
    view.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { $('#ab').focus(); const c = b.dataset.c; if (c === 'link') { const u = prompt('Link URL'); if (u) document.execCommand('createLink', false, u); } else document.execCommand(c); touch(); });
    const dupCheck = () => { if (!a.title || !titleTaken(a.title, a.id)) return false; $('#ft').classList.add('invalid'); const e = $('#ft .err'); e.textContent = DUP; e.hidden = false; state = 'Title already in use'; cls = 'bad'; render(); $('#at').focus(); return true; };
    function save() {
      read(); if (dupCheck()) return false; if (!a.title && !a.desc && !a.body) { state = 'Nothing to save yet'; cls = 'warn'; render(); return false; }
      if ($('#sf').checked) { failed = true; state = 'Save failed · changes not saved'; cls = 'bad'; $('#sf').checked = false; render(); return false; }
      a.edited = now(); a.title = a.title || 'Untitled article';
      if (isNew) { const n = { ...a, id: Store.newId(), _authorId: Store.user && Store.user.uid, _authorName: Store.user && Store.user.name }; articles.unshift(n); draftNew = null; a = n; location.replace(`#/articles/${n.id}/edit`); }
      dirty = false; failed = false; state = 'All changes saved · just now'; cls = 'ok'; render(); toast('Draft saved'); return true;
    }
    $('#sv').onclick = () => { const ok = save(); if (ok) { if (isNew) return; $('#sv').blur(); } };
    function validate() {
      read(); { const e0 = $('#ft .err'); if (e0) e0.textContent = 'Enter an article title.'; }
      const bad = { ft: !a.title, fd: !a.desc, fb: $('#ab').textContent.trim().length < 20 || !a.cat, fc: !a.cat };
      Object.entries(bad).forEach(([k, v]) => { $('#' + k).classList.toggle('invalid', v); const e = $('#' + k + ' .err'); if (e) e.hidden = !v; });
      const any = Object.values(bad).some(Boolean); if (any) { state = 'Complete required fields'; cls = 'bad'; render(); }
      if (!any && dupCheck()) return false;
      return !any;
    }
    $('#sb').onclick = () => {
      if (!validate()) return;
      openModal(`<h3>Submit this article for review?</h3><p>Your latest changes will be saved and sent to a reviewer. The article stays hidden from users until it is published.</p><div class="target"><b>${esc(a.title)}</b><span>${esc(a.cat)}  ·  ${changes ? 'Changes requested' : 'Draft'}</span></div><div class="actions"><button class="btn" data-x>Keep editing</button><button class="btn primary" data-ok>Save and submit</button></div>`, (r, close) => {
        $('[data-x]', r).onclick = close;
        $('[data-ok]', r).onclick = () => { close(); read(); a.edited = now(); if (isNew) { const n = { ...a, id: Store.newId(), _authorId: Store.user && Store.user.uid, _authorName: Store.user && Store.user.name }; articles.unshift(n); draftNew = null; a = n; } a.status = 'review'; a.feedback = ''; dirty = false; toast('Submitted for review'); location.hash = `#/articles/${a.id}/view`; };
      });
    };
    $('#pv').onclick = () => { read(); openModal(`<h3>${esc(a.title || 'Untitled article')}</h3><p>${esc(a.desc)}</p><div class="article-body" style="max-height:50vh;overflow:auto;margin-bottom:20px">${a.body || '<p style="color:var(--muted)">Nothing written yet.</p>'}</div><div class="actions"><button class="btn primary" data-x>Close preview</button></div>`, (r, close) => $('[data-x]', r).onclick = close); };
    const dl = $('#dl'); if (dl) dl.onclick = () => openModal(`<h3>Move this draft to Deleted Articles?</h3><p>This article will leave the draft collection. It will not be visible to users.</p><div class="target"><b>${esc(a.title)}</b><span>${esc(a.cat)}  ·  Draft</span></div><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Delete</button></div>`, (r, close) => { $('[data-x]', r).onclick = close; $('[data-ok]', r).onclick = () => { close(); a.status = 'deleted'; a.edited = now(); toast('Moved to Deleted Articles'); location.hash = '#/articles/list/drafts'; }; });
    $('#bk').onclick = () => {
      read(); if (!dirty) return void (location.hash = '#/articles/list/drafts');
      openModal(`<h3>Save changes before leaving?</h3><p>You have unsaved changes to this draft. Save them before returning to the collection.</p><div class="target"><b>${esc(a.title || 'Untitled article')}</b><span>${esc(a.cat || 'No category')}  ·  Draft</span></div><div class="actions"><button class="btn" data-x>Keep editing</button><button class="btn" data-lv>Leave without saving</button><button class="btn primary" data-sv>Save and leave</button></div>`, (r, close) => {
        $('[data-x]', r).onclick = close;
        $('[data-lv]', r).onclick = () => { close(); dirty = false; location.hash = '#/articles/list/drafts'; };
        $('[data-sv]', r).onclick = () => { close(); if (save()) location.hash = '#/articles/list/drafts'; };
      });
    };
    render();
  }

  /* ---------- Article read-only views ---------- */
  function articleView(id, live) {
    const a = A(id); if (!a) return notFound();
    const pub = a.status === 'published';
    const body = `<section class="card"><div class="tag-row"><span>${esc(a.cat)}</span><span>Guide article</span></div><h2 style="font-size:40px;margin-bottom:14px">${esc(a.title)}</h2><p style="color:var(--muted);font-size:20px;margin-bottom:24px">${esc(a.desc)}</p><div class="article-body">${a.body}</div></section>`;
    let side;
    if (pub) side = `<section class="card"><h3 class="xl" style="font-size:28px">Publication details</h3>${kv('Status', 'Published')}${kv('Author', a._authorName || '--')}${kv('Visibility', 'Visible to all users')}${kv('Category', a.cat)}${kv('Published', a.publishedAt || 'Just now')}<div class="stack" style="gap:12px"><button class="btn block" id="ed">Edit article</button><a class="btn primary block" href="#/articles/${a.id}/view-live">View live article</a></div><p class="hint" style="margin-top:14px">Edits can be reviewed before updating the live guide.</p></section>
      <section class="card"><h3 class="xl" style="font-size:28px">Manage availability</h3><p style="color:var(--muted);line-height:1.5;margin-bottom:16px">Unpublish this guide to hide it from users and move it back to drafts.</p><div class="stack" style="gap:12px"><button class="btn block" id="ar">Archive Article</button><button class="btn block" id="de">Delete Article</button><button class="btn danger block" id="up">Unpublish article</button></div></section>`;
    else side = `<section class="card"><h3 class="xl" style="font-size:28px">Submission details</h3>${kv('Status', ART_LABEL[a.status])}${kv('Author', a._authorName || '--')}${kv('Category', a.cat)}${kv('Visibility', 'Not visible to users')}<h4 style="font-size:22px;margin:18px 0 8px;font-weight:500">What happens next?</h4><p style="color:var(--muted);line-height:1.5;margin-bottom:18px">A reviewer checks your guide and either publishes it or requests changes.</p><a class="btn block" href="#/articles/list/mine">Go to My Articles</a>${a.status === 'review' && isSA() ? `<a class="btn primary block" style="margin-top:12px" href="#/articles/${a.id}/review">Open as reviewer</a>` : ''}</section>`;
    if (live) { view.innerHTML = `${crumb([['Guide Articles', '#/articles/list/guide'], [a.cat, '']])}<div class="page-head"><h2>Help guide</h2>${back('Back', 'javascript:history.back()')}</div>${body}`; return; }
    view.classList.add('ga', 'rvw');
    view.innerHTML = `${pub ? crumb([['Guide Articles', '#/articles/list/guide'], ['Published Articles', '#/articles/list/published'], ['Article', '']]) : crumb([['Articles', '#/articles'], ['My Articles', '#/articles/list/mine'], ['Submitted for review', '']])}
      <div class="page-head"><h2>${pub ? 'Published article' : 'Submitted for review'}</h2>${back('Back to articles', '#/articles/list/' + (pub ? 'published' : 'mine'))}</div><div class="grid cols-main">${body}<aside class="stack">${side}</aside></div>`;
    if (!isSA()) { const e0 = $('#ed'); if (e0) e0.remove(); const u0 = $('#up'); if (u0) u0.closest('section').remove(); }
    const ed = $('#ed'); if (ed) ed.onclick = () => { a.status = 'draft'; a.edited = now(); toast('Article moved back to drafts for editing'); location.hash = `#/articles/${a.id}/edit`; };
    const ar = $('#ar'); if (ar) ar.onclick = () => { Store.log(`Archived an article (${a.title})`, 'Article'); a.status = 'archived'; a.edited = now(); toast('Article archived'); location.hash = '#/articles/list/archived'; };
    const de = $('#de'); if (de) de.onclick = () => openModal(`<h3>Delete this article?</h3><p>Users will no longer see it. It moves to Deleted Articles.</p><div class="target"><b>${esc(a.title)}</b><span>${esc(a.cat)}  ·  Published</span></div><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Delete Article</button></div>`, (r, close) => { $('[data-x]', r).onclick = close; $('[data-ok]', r).onclick = () => { close(); Store.log(`Deleted an article (${a.title})`, 'Article'); a.status = 'deleted'; a.edited = now(); toast('Article deleted'); location.hash = '#/articles/list/deleted'; }; });
    const up = $('#up'); if (up) up.onclick = () => openModal(`<h3>Unpublish this guide?</h3><p>Users will no longer see it. It moves back to drafts.</p><div class="target"><b>${esc(a.title)}</b><span>${esc(a.cat)}  ·  Published</span></div><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Unpublish article</button></div>`, (r, close) => { $('[data-x]', r).onclick = close; $('[data-ok]', r).onclick = () => { close(); a.status = 'draft'; a.edited = now(); toast('Article unpublished'); location.hash = '#/articles/list/drafts'; }; });
  }
  function review(id) {
    const a = A(id); if (!a) return notFound();
    if (!isSA() || a.status !== 'review') return location.hash = `#/articles/${id}/view`;
    view.classList.add('ga', 'rvw');
    view.innerHTML = `${crumb([['Guide Articles', '#/articles/list/guide'], ['Review', '']])}
      <div class="page-head"><h2>Review article</h2><a class="btn primary" href="#/articles">Back to articles</a></div>
      <div class="grid cols-main"><section class="card"><div class="tag-row"><span>${esc(a.cat)}</span><span>Guide article</span></div><h2 style="font-size:40px;margin-bottom:14px">${esc(a.title)}</h2><p style="color:var(--muted);font-size:20px;margin-bottom:24px">${esc(a.desc)}</p><div class="article-body">${a.body}</div></section>
      <aside class="stack"><section class="card"><h3 class="xl" style="font-size:28px">Review decision</h3>${kv('Status', 'Under Review')}${kv('Author', a._authorName || '--')}${kv('Current visibility', 'Not visible to users')}<div class="field" id="fn"><label for="rv" class="label">Reviewer note</label><textarea id="rv" placeholder="Describe any corrections or missing details…"></textarea><div class="err" hidden>Add a note so the author knows what to change.</div></div>
        <div class="stack" style="gap:12px"><button class="btn block" id="rc">Request changes</button><button class="btn primary block" id="pb">Publish article</button></div><p class="hint" style="margin-top:14px">Publishing makes this guide visible to users.</p></section>
        <section class="card"><h3 class="xl" style="font-size:28px">Review focus</h3>${[['01', 'Accuracy', 'Check that the connection steps match the app.'], ['02', 'Clarity', 'Make sure each step is easy for users to follow.'], ['03', 'Next steps', 'Confirm that users know how to get more help.']].map(([n, h, p]) => `<div style="display:flex;gap:14px;margin-bottom:18px"><b style="color:var(--accent)">${n}</b><div><b style="font-size:18px">${h}</b><p style="color:var(--muted);line-height:1.4;margin-top:4px">${p}</p></div></div>`).join('')}</section></aside></div>`;
    $('#rc').onclick = () => { const v = $('#rv').value.trim(); $('#fn').classList.toggle('invalid', !v); $('#fn .err').hidden = !!v; if (!v) return $('#rv').focus(); Store.log(`Requested changes on an article (${a.title})`, 'Article'); a.status = 'changes'; a.feedback = v; a.edited = now(); toast('Changes requested'); location.hash = '#/articles/' + a.id + '/edit'; };
    $('#pb').onclick = () => { Store.log(`Published an article (${a.title})`, 'Article'); a.status = 'published'; a.publishedAt = now(); toast('Article published'); location.hash = `#/articles/${a.id}/view`; };
  }

  /* ---------- Super Admin: Create guide article ---------- */
  function guideCreate() {
    let cur = null, state = 'Not saved yet', cls = '';
    view.classList.add('ga');
    view.innerHTML = `${crumb([['Guide Articles', '#/articles/list/guide'], ['Create article', '']])}
      <div class="page-head"><h2>Create guide article</h2><button class="btn primary" id="gs">Submit article</button></div>
      <div class="grid cols-main"><section class="card"><div class="page-head" style="margin-bottom:16px"><h3 class="xl" style="margin:0">Article content</h3><span class="status-line" id="gst" aria-live="polite">Not saved yet</span></div>
        <div class="field" id="gft"><label class="sm" for="gt">Article title</label><input id="gt" placeholder="Enter an article title"><div class="err" hidden>Enter an article title.</div></div>
        <div class="field" id="gfd"><label class="sm" for="gd">Short description</label><input id="gd" placeholder="Summarize what this guide will help users do…"><div class="err" hidden>Add a short description.</div></div>
        <div class="field" id="gfb"><label class="sm">Guide content</label><div class="rte"><div class="rte-bar" role="toolbar"><button type="button" data-c="bold"><b>B</b></button><button type="button" data-c="italic"><i>I</i></button><button type="button" data-c="insertUnorderedList">• List</button><button type="button" data-c="insertOrderedList">1. List</button><button type="button" data-c="link" style="color:var(--accent)">Link</button></div>
          <div class="rte-body" id="gb" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Write your guide here. Include clear troubleshooting steps and a next step if the problem continues."></div></div><div class="err" hidden>Add guide content with troubleshooting steps.</div></div>
        <div class="save-row"><span>Changes are saved as a draft.</span><button class="btn primary" id="gv" style="min-width:180px">Save draft</button></div></section>
      <aside class="stack"><section class="card"><h3>Article settings</h3><div class="kv kvrow"><span>Status</span><b style="color:var(--accent);font-size:16px">Draft</b></div><div class="field" id="gfc"><label class="sm" for="gc">Category</label><select id="gc"><option value="">Select a category</option>${CATS.map(c => `<option>${c}</option>`).join('')}</select><div class="err" hidden>Choose a category.</div></div><div class="kv"><span>Visibility</span><b>Visible to users after publishing</b></div><p class="hint">Drafts are only visible to the support team.</p></section>
        <section class="card"><h3>Before you publish</h3><ul class="check" id="gck"></ul><div class="note"><b>Review the user experience</b><p>Use Preview to check how this guide will appear to users before publishing.</p></div></section>
        <section class="card"><h3>Made for faster support</h3><p style="color:var(--muted);line-height:1.5;margin-bottom:14px">A clear connection guide can help users troubleshoot before opening a ticket.</p><a class="link" href="#/articles/list/published" style="font-size:14px">Guide Articles → Published Articles</a></section></aside></div>`;
    const read = () => ({ title: $('#gt').value.trim(), desc: $('#gd').value.trim(), cat: $('#gc').value, body: $('#gb').innerHTML.trim() });
    const render = () => { const s_ = $('#gst'); s_.textContent = state; s_.className = 'status-line ' + cls; const v = read();
      $('#gck').innerHTML = [['Clear, descriptive title', v.title.length > 3], ['Category selected', !!v.cat], ['Troubleshooting steps added', $('#gb').textContent.trim().length > 20]].map(([l, ok]) => `<li class="${ok ? 'done' : ''}">${l}</li>`).join(''); };
    ['gt', 'gd', 'gc'].forEach(i => $('#' + i).addEventListener('input', () => { state = 'Unsaved changes'; cls = 'warn'; render(); }));
    $('#gb').addEventListener('input', () => { state = 'Unsaved changes'; cls = 'warn'; render(); });
    view.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { $('#gb').focus(); const c = b.dataset.c; if (c === 'link') { const u = prompt('Link URL'); if (u) document.execCommand('createLink', false, u); } else document.execCommand(c); render(); });
    const dupG = () => { const v = read(); if (!v.title || !titleTaken(v.title, cur && cur.id)) return false; $('#gft').classList.add('invalid'); const e = $('#gft .err'); e.textContent = DUP; e.hidden = false; state = 'Title already in use'; cls = 'bad'; render(); $('#gt').focus(); return true; };
    const save = status => { const v = read(); if (!cur) { cur = { id: Store.newId(), feedback: '', _authorId: Store.user && Store.user.uid, _authorName: Store.user && Store.user.name }; articles.unshift(cur); } Object.assign(cur, v, { title: v.title || 'Untitled article', status, edited: now() }); return cur; };
    $('#gv').onclick = () => { if (dupG()) return; const v = read(); if (!v.title && !v.desc && !v.body) { state = 'Nothing to save yet'; cls = 'warn'; return render(); } save('draft'); state = 'Draft saved just now'; cls = 'ok'; render(); toast('Draft saved'); };
    $('#gs').onclick = () => {
      const v = read(), bad = { gft: !v.title, gfd: !v.desc, gfb: $('#gb').textContent.trim().length < 20, gfc: !v.cat };
      Object.entries(bad).forEach(([k, b]) => { $('#' + k).classList.toggle('invalid', b); $('#' + k + ' .err').hidden = !b; });
      if (Object.values(bad).some(Boolean)) { state = 'Complete required fields'; cls = 'bad'; return render(); }
      if (dupG()) return;
      const a = save('review'); toast('Article submitted'); location.hash = `#/articles/${a.id}/review`;
    };
    render();
  }

  /* ---------- settings: admin management + activity log ---------- */
  const ROLE = r => r === 'super_admin' ? 'Super Admin' : 'Admin';
  const MON = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  const dateOf = ms => { const d = new Date(ms); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
  const timeOf = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const backLink = (href, label) => `<a class="pg-back" href="${href}">← ${label}</a>`;
  const head = (title, sub, extra = '') => `<div class="pg-head"><div><h2 class="pg-title">${title}</h2><p class="pg-sub">${sub}</p></div>${extra}</div>`;
  const pagerHtml = (st, per, total, noun) => { const pages = Math.max(1, Math.ceil(total / per)); st.page = Math.min(st.page, pages);
    return `<div class="pager"><span>Showing ${total ? (st.page - 1) * per + 1 : 0}–${Math.min(st.page * per, total)} of ${total} ${noun}</span><div><button data-p="1" ${st.page === 1 ? 'disabled' : ''}>First</button><button data-p="${st.page - 1}" ${st.page === 1 ? 'disabled' : ''}>Previous</button>${Array.from({ length: pages }, (_, i) => `<button data-p="${i + 1}" class="${i + 1 === st.page ? 'on' : ''}">${i + 1}</button>`).join('')}<button data-p="${st.page + 1}" ${st.page === pages ? 'disabled' : ''}>Next</button><button data-p="${pages}" ${st.page === pages ? 'disabled' : ''}>Last</button></div></div>`; };
  const gIcon = "<svg width=\"48\" height=\"48\" viewBox=\"0 0 48 48\" fill=\"none\" stroke=\"#76CE98\" stroke-width=\"2\" stroke-miterlimit=\"2\" stroke-linecap=\"square\"><path d=\"M15 12.5C15 14.98 12.98 17 10.5 17C8.01 17 6 14.98 6 12.5C6 10.01 8.01 8 10.5 8C12.98 8 15 10.01 15 12.5Z\"/><path d=\"M7 28H15.5V26.5C15.5 22.7 13.3 20.5 10.5 20.5C7.7 20.5 5.5 22.7 5.5 26.5V28H7Z\"/><path d=\"M42 12.5C42 14.98 39.98 17 37.5 17C35.01 17 33 14.98 33 12.5C33 10.01 35.01 8 37.5 8C39.98 8 42 10.01 42 12.5Z\"/><path d=\"M34 28H42.5V26.5C42.5 22.7 40.3 20.5 37.5 20.5C34.7 20.5 32.5 22.7 32.5 26.5V28H34Z\"/><path d=\"M28 23C28 25.20 26.20 27 24 27C21.79 27 20 25.20 20 23C20 20.79 21.79 19 24 19C26.20 19 28 20.79 28 23Z\"/><path d=\"M13.5 42.5H36V41C36 35.2 30.8 31.5 24 31.5C17.2 31.5 12 35.2 12 41V42.5H13.5Z\"/></svg>";
  const lIcon = "<svg width=\"34\" height=\"38\" viewBox=\"0 0 34 38\" fill=\"none\" stroke=\"#76CE98\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M29.44 16.11V15.22C29.44 8.51 29.44 5.16 27.36 3.08C25.27 1.00 21.92 1 15.22 1C8.51 1 5.16 1 3.08 3.08C1.00 5.16 1 8.51 1 15.22V23.22C1 29.06 1 31.98 2.61 33.95C2.91 34.31 3.23 34.64 3.59 34.94C5.56 36.55 8.48 36.55 14.33 36.55M8.11 9.88H22.33M8.11 17H15.22\"/><path d=\"M27.66 30.33L25 29.35V24.99M17 28.55C17 29.60 17.20 30.64 17.60 31.61C18.01 32.58 18.60 33.46 19.34 34.21C20.08 34.95 20.96 35.54 21.93 35.94C22.90 36.34 23.94 36.55 25 36.55C26.05 36.55 27.09 36.34 28.06 35.94C29.03 35.54 29.91 34.95 30.65 34.21C31.39 33.46 31.98 32.58 32.39 31.61C32.79 30.64 33 29.60 33 28.55C33 26.43 32.15 24.39 30.65 22.89C29.15 21.39 27.12 20.55 25 20.55C22.87 20.55 20.84 21.39 19.34 22.89C17.84 24.39 17 26.43 17 28.55Z\"/></svg>";
  function settingsHome() {
    view.classList.add('tkl');
    view.innerHTML = `<h2 class="pg-title">Settings</h2><p class="pg-sub">Manage admin account and access activity logs.</p>
      <div class="set-cards"><a class="set-card" href="#/settings/admins"><div class="sc-head">${gIcon}<h3>Admin Management</h3></div><p>Control who can access Salin-Suri Support Help Center</p></a>
      <a class="set-card" href="#/settings/logs"><div class="sc-head">${lIcon}<h3>Activity Logs</h3></div><p>Monitor administrator activity in Salin-Suri Help Center</p></a></div>`;
  }
  const aState = { q: '', role: '', page: 1 };
  function adminList() {
    view.innerHTML = '<div class="empty"><p>Loading…</p></div>';
    Store.listUsers().then(all => {
      if (!/^#\/settings\/admins$/.test(location.hash)) return;
      const per = 12, q = aState.q.toLowerCase();
      const rows = all.filter(u => (!aState.role || u.role === aState.role) && (!q || [u.name, u.email, ROLE(u.role)].join(' ').toLowerCase().includes(q)));
      view.innerHTML = backLink('#/settings', 'Settings') + head('Admin Management', 'Review this admin’s account details and support permissions.', '<a class="btn primary" href="#/settings/admins/new">Create admin account</a>') + `
        <div class="tools"><div class="search"><svg viewBox="0 0 18 18"><circle cx="8" cy="8" r="6"/><path d="m13 13 4 4"/></svg><input id="aq" placeholder="Search admin name, email, access" value="${esc(aState.q)}" aria-label="Search admins"></div>
        <select id="ar" aria-label="Role"><option value="">Role</option><option value="super_admin" ${aState.role === 'super_admin' ? 'selected' : ''}>Super Admin</option><option value="admin" ${aState.role === 'admin' ? 'selected' : ''}>Admin</option></select></div>
        <section class="card"><div class="scroll"><table class="table"><thead><tr><th>Admin Name</th><th>Email</th><th>Role</th><th>Action</th></tr></thead><tbody>
        ${rows.slice((aState.page - 1) * per, aState.page * per).map(u => `<tr class="click" data-go="#/settings/admins/${u.uid}"><td class="nm">${esc(u.name)}</td><td class="em">${esc(u.email)}</td><td class="rl">${ROLE(u.role)}</td><td><a class="lnk" href="#/settings/admins/${u.uid}">Edit account →</a></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--muted)">No accounts found.</td></tr>'}
        </tbody></table></div>${pagerHtml(aState, per, rows.length, 'accounts')}</section>`;
      $('#aq').oninput = e => { aState.q = e.target.value; aState.page = 1; adminList(); const i = $('#aq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
      $('#ar').onchange = e => { aState.role = e.target.value; aState.page = 1; adminList(); };
      view.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { aState.page = +b.dataset.p; adminList(); });
    }, e => { view.innerHTML = `<div class="empty"><h3>Couldn’t load accounts</h3><p>${esc(e.message)}</p></div>`; });
  }
  const roleCards = sel => [['admin', 'Admin', 'For team members managing day-to-day support.', ['Manage and respond to support tickets', 'Create and update help center articles', 'No access to admin account management']],
    ['super_admin', 'Super Admin', 'For team leads managing support and account access.', ['All Admin permissions', 'Manage admin accounts and assign roles', 'Manage support settings and preferences']]]
    .map(([v, t, d, b]) => `<label class="role-card ${sel === v ? 'on' : ''}"><input type="radio" name="role" value="${v}" ${sel === v ? 'checked' : ''}><span class="dot"></span><div><h4>${t}</h4><p>${d}</p><ul>${b.map(x => `<li>${x}</li>`).join('')}</ul></div></label>`).join('');
  function adminForm(user) {
    const edit = !!user, fb = Store.mode === 'firebase';
    const backH = edit ? backLink('#/settings/admins/' + user.uid, 'View admin account') : backLink('#/settings/admins', 'Admin Management');
    const self = edit && Store.user && user.uid === Store.user.uid;
    view.innerHTML = backH + head(edit ? 'Edit Admin Account' : 'Create Admin Account', edit ? `Update ${esc(user.name)}’s account details and access to Salin-Suri Support.` : 'Add a team member and choose their access to Salin-Suri Support.') + `
      <form class="form-card" id="af" novalidate>
        <h3>Account details</h3><p class="hl">${edit ? 'Update the admin’s name and sign-in email. Both fields are required.' : 'Enter the admin’s name and work email.'}</p>
        <div class="two"><div class="fld"><label for="fn">Full name</label><input id="fn" placeholder="Enter full name" value="${esc(edit ? user.name : '')}"><small>Use the name your team will recognize.</small><em class="err" hidden></em></div>
        <div class="fld"><label for="fe">Email address</label><input id="fe" type="email" placeholder="name@salin-suri.app" value="${esc(edit ? user.email : '')}" ${edit && fb ? 'disabled' : ''}><small>${edit ? (fb ? 'Sign-in email is changed in the Firebase console.' : 'Used to sign in and receive account notifications.') : 'An invitation will be sent to this email.'}</small><em class="err" hidden></em></div></div>
        <hr><h3>Role &amp; access</h3><p class="hl">Choose the level of access this admin needs.</p>
        <div class="roles" id="rc">${roleCards(edit ? user.role : 'admin')}</div>${self ? '<p class="hl">You can’t change your own role.</p>' : ''}
        <div class="form-foot">${edit ? '<span>Changes are not applied until you save.</span>' : ''}<a class="btn cancel" href="${edit ? '#/settings/admins/' + user.uid : '#/settings/admins'}">Cancel</a><button class="btn primary" id="sv" type="submit">${edit ? 'Save changes' : 'Create account'}</button></div></form>`;
    if (!edit) { let touched = false; $('#fe').addEventListener('input', () => { touched = true; });
      $('#fn').addEventListener('input', e => { if (touched) return; const slug = e.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''); $('#fe').value = slug ? slug + '@salin-suri.app' : ''; }); }
    if (self) view.querySelectorAll('[name=role]').forEach(r => r.disabled = true);
    view.querySelectorAll('[name=role]').forEach(r => r.onchange = () => view.querySelectorAll('.role-card').forEach(c => c.classList.toggle('on', c.querySelector('input').checked)));
    $('#af').onsubmit = e => {
      e.preventDefault();
      const name = $('#fn').value.trim(), email = $('#fe').value.trim(), role = (view.querySelector('[name=role]:checked') || {}).value || 'admin';
      const bad = (el, m) => { const er = el.parentNode.querySelector('.err'); er.textContent = m; er.hidden = !m; el.classList.toggle('invalid', !!m); return !!m; };
      const b1 = bad($('#fn'), name ? '' : 'Enter the full name.'), b2 = bad($('#fe'), /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? '' : 'Enter a valid email address.');
      if (b1 || b2) return;
      const go = $('#sv'); go.disabled = true;
      const p = edit ? Store.updateUser(user.uid, { name, role: self ? user.role : role, email }) : Store.createUser({ name, email, role });
      p.then(u => {
        Store.log(edit ? `Updated an administrator (${name})` : `Added an administrator (${name})`, 'Administration Management');
        toast(edit ? 'Changes saved' : 'Account created' + ' · default password set');
        location.hash = edit ? '#/settings/admins/' + user.uid : '#/settings/admins';
      }, err => { go.disabled = false; bad($('#fe'), err.message); });
    };
  }
  function adminView(uid) {
    Store.getUser(uid).then(u => {
      if (!u) return notFound();
      const sa = u.role === 'super_admin';
      const rows = [['Support tickets', 'View, respond to, and resolve support tickets', 1], ['Help center articles', 'Create and update help center content', 1], ['Admin management', 'Create accounts and manage admin roles', sa]];
      view.innerHTML = backLink('#/settings/admins', 'Admin Management') + head('View Admin Account', 'Review this admin’s account details and support permissions.', `<a class="btn primary" href="#/settings/admins/${u.uid}/edit">Edit account</a>`) + `
        <section class="card acct"><h3>${esc(u.name)}</h3><p class="em">${esc(u.email)}</p><hr><div class="three"><div><small>Full name</small><b>${esc(u.name)}</b></div><div><small>Email address</small><b>${esc(u.email)}</b></div><div><small>Assigned role</small><b class="ok">${ROLE(u.role)}</b></div></div></section>
        <section class="card acct"><h3>Role &amp; permissions</h3><p class="em">${sa ? 'Super Admin has full access, including account management.' : 'Admin access covers day-to-day support. Account management is restricted to Super Admins.'}</p>
        <div class="perm head"><span>Area</span><span>Access</span></div>${rows.map(r => `<div class="perm"><span><b>${r[0]}</b><small>${r[1]}</small></span><span class="${r[2] ? 'ok' : 'no'}">${r[2] ? 'Allowed' : 'Not allowed'}</span></div>`).join('')}</section>`;
    }, e => { view.innerHTML = `<div class="empty"><h3>Couldn’t load account</h3><p>${esc(e.message)}</p></div>`; });
  }
  const lgState = { q: '', mod: '', page: 1 };
  function logsPage() {
    view.innerHTML = '<div class="empty"><p>Loading…</p></div>';
    Store.listLogs().then(all => {
      if (location.hash !== '#/settings/logs') return;
      const per = 11, q = lgState.q.toLowerCase();
      const rows = all.filter(l => (!lgState.mod || l.module === lgState.mod) && (!q || [dateOf(l.at), l.name, l.activity, l.module].join(' ').toLowerCase().includes(q)));
      view.innerHTML = backLink('#/settings', 'Settings') + head('Activity Log', 'Review administrator actions across Salin-Suri Support.') + `
        <div class="tools"><div class="search"><svg viewBox="0 0 18 18"><circle cx="8" cy="8" r="6"/><path d="m13 13 4 4"/></svg><input id="lq" placeholder="Search date &amp; time, administrator, activity, &amp; module" value="${esc(lgState.q)}" aria-label="Search activity"></div>
        <select id="lm" aria-label="Module"><option value="">Module</option>${['Administration Management', 'Ticket', 'Article'].map(m => `<option ${lgState.mod === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
        <section class="card"><div class="scroll"><table class="table"><thead><tr><th>Date &amp; Time</th><th>Administrator</th><th>Activity</th><th>Module</th></tr></thead><tbody>
        ${rows.slice((lgState.page - 1) * per, lgState.page * per).map(l => `<tr><td class="nm" title="${esc(timeOf(l.at))}">${dateOf(l.at)}</td><td class="nm">${esc(l.name)}</td><td class="em">${esc(l.activity)}</td><td class="rl">${esc(l.module)}</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--muted)">No activity yet.</td></tr>'}
        </tbody></table></div>${pagerHtml(lgState, per, rows.length, 'activities')}</section>`;
      $('#lq').oninput = e => { lgState.q = e.target.value; lgState.page = 1; logsPage(); const i = $('#lq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
      $('#lm').onchange = e => { lgState.mod = e.target.value; lgState.page = 1; logsPage(); };
      view.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { lgState.page = +b.dataset.p; logsPage(); });
    }, e => { view.innerHTML = `<div class="empty"><h3>Couldn’t load activity</h3><p>${esc(e.message)}</p></div>`; });
  }
  function notFound() { view.innerHTML = `<div class="empty"><h3>Page not found</h3><p>We couldn’t find what you were looking for.</p><a class="btn primary" href="#/dashboard">Back to dashboard</a></div>`; }

  /* ---------- router ---------- */
  function route() {
    try { routeInner(); } catch (e) { console.error(e); view.innerHTML = `<div class="empty"><h3>Something went wrong</h3><p>${esc(e.message)}</p><a class="btn primary" href="#/tickets">Back to tickets</a></div>`; }
  }
  function routeInner() {
    view.classList.remove('dash', 'td', 'tkl', 'ga', 'rvw');
    const h = (location.hash || '#/dashboard').replace(/^#\/?/, '').split('/').filter(Boolean); const [a, b, c] = h;
    if (!isSA() && (!a || a === 'dashboard')) { location.replace('#/tickets'); return; }
    if (!isSA() && a === 'tickets' && (c === 'resolve' || c === 'reopen') && !(T(b) && mine(T(b)))) { location.replace('#/tickets/' + b); return; }
    if (!isSA() && a === 'settings') { location.replace('#/tickets'); return; }
    const side = !a || a === 'settings' && !b || a === 'dashboard' || (a === 'tickets' && !b) || (a === 'articles' && !b);
    document.querySelector('.app').classList.toggle('no-side', !side);
    document.querySelectorAll('.sidebar [data-nav]').forEach(l => l.classList.toggle('active', l.dataset.nav === (a || 'dashboard')));
    $('#modal-root').innerHTML = '';
    if (!a || a === 'dashboard') dashboard();
    else if (a === 'tickets') !b ? ticketsList() : c === 'resolve' ? resolveForm(b) : c === 'reopen' ? reopenForm(b) : ticketDetail(b);
    else if (a === 'articles') {
      if (!b) articlesHub();
      else if (b === 'guide') guideCreate();
      else if (b === 'list') articleList(c);
      else if (b === 'new') editor('new');
      else if (c === 'edit') editor(b);
      else if (c === 'view') articleView(b);
      else if (c === 'view-live') articleView(b, true);
      else if (c === 'review') review(b);
      else notFound();
    } else if (a === 'settings') {
      if (!b) settingsHome();
      else if (b === 'logs') logsPage();
      else if (b === 'admins') { !c ? adminList() : c === 'new' ? adminForm() : h[3] === 'edit' ? Store.getUser(c).then(u => u ? adminForm(u) : notFound()) : adminView(c); }
      else notFound();
    } else notFound();
    window.scrollTo(0, 0);
  }
  view.addEventListener('click', e => { const r = e.target.closest('[data-go]'); if (r && !e.target.closest('a,button')) location.hash = r.dataset.go; });
  addEventListener('hashchange', route);
  // Persist anything that changed (diffed against the last saved copy) after user actions.
  ['click', 'change', 'submit'].forEach(ev => document.addEventListener(ev, () => setTimeout(Store.sync, 0), true));
  setInterval(Store.sync, 2000);
  const busy = () => document.querySelector('#modal-root .modal') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName);
  let pending = false;
  const refresh = () => { if (busy()) { pending = true; return; } pending = false; route(); };
  setInterval(() => { if (pending) refresh(); }, 1500);
  const doLogout = e => {
    if (e) e.preventDefault();
    const side = e && e.currentTarget && e.currentTarget.closest('.sidebar'), fromMenu = e && e.currentTarget && e.currentTarget.closest('.menu');
    const root = $('#modal-root'), prev = document.activeElement;
    root.innerHTML = `<div class="backdrop logout-bd" role="dialog" aria-modal="true" aria-label="Logout"><div class="logout-dlg ${side ? 'by-side' : fromMenu ? 'by-avatar' : ''}"><p>Are you sure you want to logout?</p><button class="lo-yes" data-yes>Logout</button><button class="lo-no" data-no>Cancel</button></div></div>`;
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', k); prev && prev.focus && prev.focus(); };
    const k = ev => { if (ev.key === 'Escape') close(); }; document.addEventListener('keydown', k);
    $('[data-no]', root).onclick = close; $('.logout-bd', root).onclick = ev => { if (ev.target === ev.currentTarget) close(); };
    $('[data-yes]', root).onclick = () => { Store.logout().finally(() => { location.href = 'login.html'; }); };
    $('[data-yes]', root).focus(); closeAll();
  };
  document.querySelectorAll('[data-logout]').forEach(el => el.addEventListener('click', doLogout));
  const menu = $('#menu'), av = $('#avatar'), pwp = $('#pwpanel'), pf = $('#pwform'), pe = $('#pwerr');
  const closeAll = () => { menu.hidden = true; pwp.hidden = true; av.setAttribute('aria-expanded', 'false'); };
  av.addEventListener('click', e => { e.stopPropagation(); const open = menu.hidden && pwp.hidden; closeAll(); if (open) { menu.hidden = false; av.setAttribute('aria-expanded', 'true'); } });
  document.addEventListener('click', e => { if (!e.target.closest('.user-menu')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
  $('#chpw').addEventListener('click', () => { menu.hidden = true; pwp.hidden = false; pf.reset(); pe.hidden = true; $('#pw1').focus(); });
  pwp.querySelectorAll('[data-eye]').forEach(b => b.addEventListener('click', () => { const i = $('#' + b.dataset.eye), show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', String(show)); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); }));
  pf.addEventListener('submit', e => {
    e.preventDefault(); const a = $('#pw1').value, b = $('#pw2').value, go = $('#pwgo');
    const fail = m => { pe.textContent = m; pe.hidden = false; };
    if (!a || !b) return fail('Enter and re-enter your new password.');
    if (a.length < 6) return fail('Password must be at least 6 characters.');
    if (a !== b) return fail('Passwords do not match.');
    pe.hidden = true; go.disabled = true;
    Store.changePassword(a).then(() => { toast('Password updated'); closeAll(); }, err => fail(err.message)).finally(() => { go.disabled = false; });
  });
  const markNav = () => document.querySelectorAll('.pager button').forEach(b => b.classList.toggle('nav', !/^\d+$/.test(b.textContent.trim())));
  new MutationObserver(markNav).observe(view, { childList: true, subtree: true });
  const startErr = e => { console.error(e); view.innerHTML = `<div class="empty"><h3>We couldn’t load your workspace</h3><p>${esc(e.message || String(e))}</p><button class="btn primary" onclick="location.reload()">Try again</button> <a class="btn" href="login.html">Back to login</a></div>`; };
  view.innerHTML = '<div class="empty"><p>Loading…</p></div>';
  Store.start({ tickets, articles, onChange: refresh, onError: e => { console.error(e); toast(e.code === 'permission-denied' ? 'Not allowed by Firestore rules' : 'Database error: ' + (e.message || e)); } })
    .then(() => {
      const u = Store.user || {};
      if (u.name) ME = u.name;
      $('#mn').textContent = u.name || ''; $('#me').textContent = u.email || ''; $('#hn').textContent = u.name || ''; $('#he').textContent = u.email || '';
      av.textContent = (u.name || '?').trim().charAt(0).toUpperCase();
      document.body.classList.toggle('is-admin', !isSA());
      route();
    }, startErr);
})();
