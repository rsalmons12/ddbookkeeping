// CPA review: one place for everything the CPA needs from the owner. What's waiting on a
// decision (sorting, write-offs, 1099s, statements), the business profile (EIN, type of
// business, owners), notes and questions for the CPA, and the package that holds it all.
import { $, $$, esc, fmt, api, B, can, toast } from './lib.js';
import { headline } from './yearend.js';

const ENTITIES = {
  sole: 'Sole proprietor (Schedule C)', smllc: 'Single-member LLC (Schedule C)', partnership: 'Partnership or multi-member LLC (Form 1065)',
  scorp: 'S corporation (Form 1120-S)', ccorp: 'C corporation (Form 1120)', nonprofit: 'Nonprofit', other: 'Other / not sure',
};
let year = null;

// What each checklist item's button says.
const ACTION = { uncategorized: 'Sort them', statements: 'Fix', checks: 'Name them', profile: 'Fill in', '1099': 'See list', outstanding: 'See checks' };

export async function show(el, opts = {}) {
  const [ye, bk] = await Promise.all([api(B('/yearend')), api(B())]);
  const years = ye.years;
  if (!year || !years.some(y => y.year === year)) year = (headline(years) || years[0])?.year || String(new Date().getFullYear());
  const profile = bk.book.profile || {};
  el.innerHTML = `
    <div class="viewhead"><h1>CPA review</h1>
      ${years.length ? `<span class="dl"><select id="cpayear" aria-label="Tax year">${years.map(y => `<option${y.year === year ? ' selected' : ''}>${y.year}</option>`).join('')}</select></span>` : ''}</div>
    <div id="cpaneeds"></div>
    <div class="panel" id="sec-profile">
      <div class="ph"><h2>Business profile</h2><span class="hint">Goes in the package, so your CPA has it</span></div>
      <div id="cpaprofile"></div>
    </div>
    <div class="panel" id="sec-notes">
      <div class="ph"><h2>Notes and questions for your CPA</h2></div>
      <p class="hint">Anything your CPA should know: a property sale, partner payouts, a new loan, money you put in, things you weren't sure how to file. It goes at the top of the package.</p>
      <textarea id="cpanotes" rows="6" ${can('settings') ? '' : 'disabled'} placeholder="e.g. Sold the building on Oct 10 for $1,063,370 (closing statement attached). Paid each partner their share in October.">${esc(profile.notes || '')}</textarea>
      ${can('settings') ? '<div class="formbtns"><button class="btn" id="savenotes">Save notes</button></div>' : ''}
    </div>`;
  $('#cpayear', el)?.addEventListener('change', e => { year = e.target.value; needs($('#cpaneeds', el), opts); });
  profileForm($('#cpaprofile', el), bk.book);
  $('#savenotes', el)?.addEventListener('click', async () => {
    try { await api(B(), { method: 'PATCH', json: { name: bk.book.name, profile: { notes: $('#cpanotes', el).value } } }); toast('Notes saved. They go in the package.'); }
    catch (e) { toast(e.message); }
  });
  await needs($('#cpaneeds', el), opts);
  if (opts.sub) setTimeout(() => $(`#sec-${opts.sub}`, el)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
}

// Everything waiting on the owner for this year, then the package.
async function needs(box, opts) {
  const [r, wo, ai] = await Promise.all([api(B(`/reports/year-end?year=${year}`)), api(B(`/reports/writeoffs?year=${year}`)), api(B('/yearend')).then(x => x.ai).catch(() => false)]);
  const todo = r.items.filter(i => !i.ok && !i.info);
  const notes = r.items.filter(i => !i.ok && i.info);
  const open = wo.check.filter(t => ['maybe', 'personal'].includes(t.wo.k));
  const edit = can('write');
  const count = todo.length + (open.length && !todo.some(i => /write-off/i.test(i.title)) ? 1 : 0);
  box.innerHTML = `
    <div class="panel cpahead ${count ? 'todo' : 'done'}">
      <h2>${count ? `${count} thing${count === 1 ? '' : 's'} need${count === 1 ? 's' : ''} you before your CPA can file ${esc(year)}` : `Nothing is waiting on you for ${esc(year)}`}</h2>
      <p class="hint">${r.sorted.toLocaleString()} of ${r.total.toLocaleString()} transactions sorted · ${wo.decided.toLocaleString()} write-off decision${wo.decided === 1 ? '' : 's'} made${open.length ? ` · ${open.length} to decide below` : ''}</p>
      <div class="yeactions">
        <a class="btn ${count ? 'ghost' : 'primary'}" href="${B(`/reports/year-end?year=${year}&format=zip`)}">Download the CPA package</a>
        <a class="btn ghost" href="${B(`/reports/year-end?year=${year}&format=xlsx`)}">Excel only</a>
      </div>
      <p class="hint">The package has the business profile, your notes, the books in Excel, Schedule C totals, the 1099 list, receipts, statements and W-9s.${count ? ' You can send it now; what\'s still open is listed in it.' : ''}</p>
    </div>
    <div class="panel" id="sec-needs">
      <div class="ph"><h2>Needs your decision</h2></div>
      ${todo.length || notes.length ? `<ul class="checklist">${[...todo, ...notes].map(i => `<li class="${i.info ? 'info' : 'todo'}">
        <span class="mark" aria-hidden="true">${i.info ? 'i' : '!'}</span>
        <div><b>${esc(i.title)}</b>${i.detail ? `<div class="sub">${esc(i.detail)}</div>` : ''}</div>
        ${i.link && i.link !== '#yearend' ? `<a href="${i.link === '#cpa/profile' ? '#cpa/profile' : i.link}" ${i.key === 'profile' ? 'data-goprofile' : ''}>${ACTION[i.key] || 'Fix'}</a>` : /write-off/i.test(i.title) ? '<a href="#" data-gowo>Decide below</a>' : ''}</li>`).join('')}</ul>`
        : '<p class="hint">Every checklist item is done.</p>'}
      ${open.length ? `<h3 id="sec-writeoffs">Write-off questions (${open.length})</h3>
        <p class="hint">Expenses that may or may not be deductible. Pick an answer for each; ${ai ? 'or let Claude decide one, or all of them on the Year-end tab.' : 'your answer and the reason go in the package.'}</p>
        <div class="scroll"><table class="report wolist">
          <thead><tr><th>Date</th><th>Paid to</th><th class="num">Amount</th><th>Filed as</th><th>Why it's a question</th>${edit ? '<th>Your answer</th>' : ''}</tr></thead>
          <tbody>${open.slice(0, 200).map(t => `<tr data-id="${esc(t.id)}"><td>${esc(t.date)}</td><td>${esc(t.payee || t.description)}</td><td class="num">${fmt(t.amount)}</td><td>${esc(t.category)}</td>
            <td class="why">${esc(t.wo.why)}</td>
            ${edit ? `<td class="decide"><select aria-label="Your answer"><option value="">Decide…</option><option value="yes">Write-off</option><option value="half">50% write-off</option><option value="no">Not a write-off</option></select>
              ${ai ? '<button class="notebtn" data-ask>Claude decide</button>' : ''}</td>` : ''}</tr>`).join('')}</tbody>
        </table></div>${open.length > 200 ? `<p class="hint">The first 200 are shown; the rest are on the Year-end tab.</p>` : ''}` : ''}
    </div>`;
  const refresh = async () => { await opts.reload?.(); needs(box, opts); };
  $('[data-gowo]', box)?.addEventListener('click', e => { e.preventDefault(); $('#sec-writeoffs', box)?.scrollIntoView({ behavior: 'smooth' }); });
  $('[data-goprofile]', box)?.addEventListener('click', e => { e.preventDefault(); $('#sec-profile')?.scrollIntoView({ behavior: 'smooth' }); });
  $$('td.decide select', box).forEach(s => s.onchange = async () => {
    if (!s.value) return;
    try { await api(B(`/transactions/${encodeURIComponent(s.closest('tr').dataset.id)}/writeoff`), { json: { k: s.value } }); toast('Saved.'); refresh(); }
    catch (err) { toast(err.message); s.value = ''; }
  });
  $$('[data-ask]', box).forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = 'Asking…';
    try { await api(B('/ai/writeoff'), { json: { id: b.closest('tr').dataset.id } }); refresh(); }
    catch (err) { toast(err.message); b.disabled = false; b.textContent = 'Claude decide'; }
  });
}

// The business profile: who the business is, for the CPA.
function profileForm(box, book) {
  const p = book.profile || {}, edit = can('settings');
  const dis = edit ? '' : 'disabled';
  const field = (id, label, value, extra = '') => `<label class="field">${label}<input id="${id}" value="${esc(value || '')}" ${dis} ${extra}></label>`;
  const ownerRow = (o = {}) => `<tr class="ownerrow">
    <td><input data-o="name" value="${esc(o.name || '')}" placeholder="Full name" aria-label="Owner name" ${dis}></td>
    <td><input data-o="title" value="${esc(o.title || '')}" placeholder="e.g. Managing member" aria-label="Title" ${dis}></td>
    <td><input data-o="pct" type="number" min="0" max="100" step="any" value="${o.pct ?? ''}" placeholder="%" aria-label="Ownership percent" ${dis}></td>
    <td><input data-o="email" value="${esc(o.email || '')}" placeholder="Email" aria-label="Email" ${dis}></td>
    <td><input data-o="phone" value="${esc(o.phone || '')}" placeholder="Phone" aria-label="Phone" ${dis}></td>
    <td><input data-o="address" value="${esc(o.address || '')}" placeholder="Home address" aria-label="Address" ${dis}></td>
    ${edit ? '<td><button type="button" class="notebtn" data-rmowner aria-label="Remove owner">remove</button></td>' : ''}</tr>`;
  box.innerHTML = `
    <form class="profileform" id="profform">
      <div class="pgrid">
        ${field('plegal', 'Legal name', book.legal_name || book.name, 'data-book="legal_name"')}
        ${field('pdba', 'Doing business as (DBA)', p.dba)}
        ${field('pein', 'EIN', p.ein, 'placeholder="12-3456789" inputmode="numeric"')}
        <label class="field">Type of business<select id="pentity" ${dis}><option value="">Pick one…</option>${Object.entries(ENTITIES).map(([k, v]) => `<option value="${k}"${p.entity === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        ${field('pstate', 'State formed in', p.state, 'placeholder="e.g. Massachusetts"')}
        ${field('pstarted', 'Date started', p.started, 'type="date"')}
        ${field('pactivity', 'What the business does', p.activity, 'placeholder="e.g. Medical billing services"')}
        ${field('pnaics', 'NAICS code (optional)', p.naics, 'placeholder="e.g. 541219" inputmode="numeric"')}
        <label class="field">Accounting method<select id="pmethod" ${dis}><option value="">Pick one…</option><option value="cash"${p.method === 'cash' ? ' selected' : ''}>Cash (most small businesses)</option><option value="accrual"${p.method === 'accrual' ? ' selected' : ''}>Accrual</option></select></label>
        ${field('pyearend', 'Tax year ends', p.yearEnd, 'placeholder="December 31"')}
        <label class="field wide">Business address<textarea id="paddr" rows="2" ${dis}>${esc(book.address || '')}</textarea></label>
        ${field('pphone', 'Business phone', book.phone)}
        ${field('pemail', 'Business email', book.email)}
      </div>
      <h3>Owners</h3>
      <p class="hint">Everyone who owns part of the business and their share; shares should add up to 100%. Don't put Social Security numbers here: give them to your CPA directly.</p>
      <div class="scroll"><table class="report owners"><thead><tr><th>Name</th><th>Title</th><th class="num">Share %</th><th>Email</th><th>Phone</th><th>Address</th>${edit ? '<th></th>' : ''}</tr></thead>
        <tbody id="ownerrows">${(p.owners?.length ? p.owners : [{}]).map(ownerRow).join('')}</tbody></table></div>
      ${edit ? '<button type="button" class="btn ghost sm" id="addowner">Add an owner</button>' : ''}
      <p class="hint" id="pcttotal"></p>
      <h3>Your CPA</h3>
      <div class="pgrid">${field('pcpaname', 'Name or firm', p.cpaName)}${field('pcpaemail', 'Email', p.cpaEmail)}${field('pcpaphone', 'Phone', p.cpaPhone)}</div>
      ${edit ? '<div class="formbtns"><button class="btn primary">Save profile</button></div>' : '<p class="hint">Only an owner or manager can change the profile.</p>'}
    </form>`;
  const total = () => {
    const pcts = $$('[data-o="pct"]', box).map(i => i.value).filter(v => v !== '').map(Number);
    const sum = Math.round(pcts.reduce((s, n) => s + n, 0) * 100) / 100;
    $('#pcttotal', box).innerHTML = pcts.length ? (Math.abs(sum - 100) < 0.01 ? `<span class="ok">Shares add up to 100%.</span>` : `<span class="warn">Shares add up to ${sum}%, not 100%.</span>`) : '';
  };
  const wire = () => {
    $$('[data-rmowner]', box).forEach(b => b.onclick = () => { b.closest('tr').remove(); if (!$$('.ownerrow', box).length) $('#ownerrows', box).insertAdjacentHTML('beforeend', ownerRow()); wire(); total(); });
    $$('[data-o="pct"]', box).forEach(i => i.oninput = total);
  };
  $('#addowner', box)?.addEventListener('click', () => { $('#ownerrows', box).insertAdjacentHTML('beforeend', ownerRow()); wire(); });
  wire(); total();
  $('#profform', box).onsubmit = async e => {
    e.preventDefault();
    if (!edit) return;
    const owners = $$('.ownerrow', box).map(tr => Object.fromEntries($$('[data-o]', tr).map(i => [i.dataset.o, i.value.trim()]))).filter(o => o.name);
    const v = id => $('#' + id, box).value;
    try {
      const r = await api(B(), { method: 'PATCH', json: {
        name: book.name, legal_name: v('plegal'), address: v('paddr'), phone: v('pphone'), email: v('pemail'),
        profile: { dba: v('pdba'), ein: v('pein'), entity: v('pentity'), state: v('pstate'), started: v('pstarted'), activity: v('pactivity'),
          naics: v('pnaics'), method: v('pmethod'), yearEnd: v('pyearend'), owners, cpaName: v('pcpaname'), cpaEmail: v('pcpaemail'), cpaPhone: v('pcpaphone') } } });
      Object.assign(book, { legal_name: v('plegal'), address: v('paddr'), phone: v('pphone'), email: v('pemail'), profile: r.profile });
      if (r.profile?.ein) $('#pein', box).value = r.profile.ein;
      toast('Profile saved. It goes in the CPA package.');
      needs($('#cpaneeds'), {});
    } catch (err) { toast(err.message); }
  };
}
