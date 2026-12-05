// Fills a fresh database with realistic demo data through the real API,
// so the README screenshots show the app as it is actually used.
// Needs the backend running and ADMIN_EMAIL / ADMIN_PASSWORD in the env.
'use strict';

const B = process.env.API || 'http://localhost:5000/api';
const PW = process.env.DEMO_PASSWORD || 'Demo!Exam#2026x';
const DOMAIN = 'iiitkottayam.ac.in';

async function req(method, path, { token, json, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (form) body = form;
  else if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  const res = await fetch(B + path, { method, headers, body });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (res.status >= 400) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return data;
}

const login = (email, password) => req('POST', '/auth/login', { json: { email, password } });

async function main() {
  const admin = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

  async function makeUser(name, handle, role) {
    const email = `${handle}@${DOMAIN}`;
    await req('POST', '/auth/signup', { json: { name, email, password: PW } });
    if (!role) return null;
    const { users } = await req('GET', '/admin/users', { token: admin.token });
    const u = users.find((x) => x.email === email);
    await req('PATCH', `/admin/users/${u.id}/role`, { token: admin.token, json: { role } });
    const r = await login(email, PW);
    return { token: r.token, id: r.user.id, email };
  }

  const setter = await makeUser('Dr. Anitha Menon', 'anitha.menon', 'setter');
  const ravi = await makeUser('Prof. Ravi Kumar', 'ravi.kumar', 'approver');
  const meera = await makeUser('Dr. Meera Nair', 'meera.nair', 'approver');
  const arjun = await makeUser('Arjun Das', 'arjun.das', 'invigilator');
  await makeUser('Kavya Suresh', 'kavya.suresh', null); // stays pending: shows in the admin Users tab

  // A tiny but valid PDF, so filenames and sizes look real.
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
  const MIN = 60_000;
  const at = (min) => new Date(Date.now() + min * MIN).toISOString();
  // Future exams start at a tidy 9:30 AM IST (04:00 UTC) on day +N
  const day = (n, hours) => {
    const d = new Date(); d.setUTCDate(d.getUTCDate() + n); d.setUTCHours(4, 0, 0, 0);
    return [(d - Date.now()) / MIN, (d - Date.now()) / MIN + hours * 60];
  };

  async function upload(title, file, startMin, endMin, approvers, k) {
    const form = new FormData();
    form.append('file', new Blob([pdf], { type: 'application/pdf' }), file);
    form.append('title', title);
    form.append('k', String(k));
    form.append('examStartTime', at(startMin));
    form.append('examEndTime', at(endMin));
    form.append('approverIds', JSON.stringify(approvers.map((a) => a.id)));
    const p = await req('POST', '/papers', { token: setter.token, form });
    return p.id;
  }
  const approve = (id, who) => req('POST', `/papers/${id}/approve`, { token: who.token });
  const panel = [ravi, meera, arjun];

  // Unlocked: approved by 2 of 3 and opened by the invigilator inside the window
  const os = await upload('CS301 Operating Systems - End Semester', 'CS301_endsem.pdf', -10, 170, panel, 2);
  await approve(os, ravi); await approve(os, meera);
  await req('POST', `/papers/${os}/unlock`, { token: arjun.token });

  // Ready: threshold met, window open, not opened yet
  const cn = await upload('CS402 Computer Networks - End Semester', 'CS402_endsem.pdf', -5, 175, panel, 2);
  await approve(cn, ravi); await approve(cn, arjun);

  // Time-locked: fully approved but the exam starts in 2 days
  const ds = await upload('CS204 Data Structures - Quiz 2', 'CS204_quiz2.pdf', ...day(2, 1), panel, 2);
  await approve(ds, ravi); await approve(ds, meera);

  // Waiting for approvals
  const la = await upload('MA201 Linear Algebra - Mid Semester', 'MA201_midsem.pdf', ...day(1, 2), panel, 2);
  await approve(la, ravi);
  await upload('EC205 Digital Electronics - Supplementary', 'EC205_supple.pdf', ...day(3, 3), panel, 3);
  await upload('CS310 Database Systems - End Semester', 'CS310_endsem.pdf', ...day(4, 3), [ravi, meera], 2);

  console.log(`Demo data ready. Users: ${[setter, ravi, meera, arjun].map((u) => u.email).join(', ')} (password ${PW})`);
}

main().catch((e) => { console.error(e); process.exit(1); });
