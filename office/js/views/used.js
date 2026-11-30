// 중고폰 관리 — 판매 입력에서 넘어온 반납 건을 주 1회 수거·미수거 점검
(() => {
  const { esc, $, $$, md, dt, icon, badge, toast, drawer, closeDrawer } = UI;
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // 이번 주 월요일
  const monday = t => { const d = new Date(t + 'T00:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); };
  const days = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  const lastCheck = r => (r.data.checks || []).slice(-1)[0];
  const checkedWeek = (r, mon) => (r.data.checks || []).some(c => UI.localDate(c.at) >= mon);

  VIEWS.used = async (el, mod, sub) => {
    const st = (VIEWS.used.state ||= { from: '', to: '', status: '', store: '', q: '', week: false });
    const t = DB.today(), mon = monday(t);
    const rows = (await DB.list('used')).sort((a, b) => (b.ref_date || '').localeCompare(a.ref_date || ''));
    const canCheck = DB.canApprove();   // 점검: 관리자·점장(지역)
    const showStore = DB.me.role !== 'staff';
    const isOpen = r => r.status === '미수거';
    const todoWeek = () => rows.filter(r => isOpen(r) && !checkedWeek(r, mon));

    const draw = () => {
      const q = st.q.toLowerCase();
      const list = rows.filter(r => UI.inRange(r.ref_date, st) && (!st.status || r.status === st.status) && (!st.store || r.store_id === st.store)
        && (!st.week || (isOpen(r) && !checkedWeek(r, mon)))
        && (!q || JSON.stringify(r.data).toLowerCase().includes(q) || DB.memberName(r.owner).includes(q)));
      const left = todoWeek().length;
      $('#u-banner', el).className = 'wk-banner' + (left ? '' : ' ok');
      $('#u-banner', el).innerHTML = left
        ? `이번 주(${md(mon)} 월요일부터) 아직 점검 안 한 미수거 <b>${left}건</b>${canCheck ? ' · 줄마다 [수거] 또는 [미수거]를 눌러 주세요' : ''}
           <button class="btn sm" id="u-week">${st.week ? '전체 보기' : '점검 안 한 것만 보기'}</button>`
        : `이번 주(${md(mon)} 월요일부터) 미수거 점검을 모두 마쳤습니다.`;
      const wb = $('#u-week', el); if (wb) wb.onclick = () => { st.week = !st.week; draw(); };
      $('#u-kpi', el).innerHTML = [['미수거', rows.filter(isOpen).length], ['이번 주 미점검', left], ['수거', rows.filter(r => r.status === '수거').length], ['정산 완료', rows.filter(r => r.status === '정산 완료').length]]
        .map(([k, v]) => `<div class="kpi"><small>${k}</small><b>${v}건</b></div>`).join('');
      $('#u-sum', el).innerHTML = `<b>${list.length}</b>건`;
      $('#u-body', el).innerHTML = list.length ? list.map(r => {
        const lc = lastCheck(r), wk = checkedWeek(r, mon);
        return `<tr data-id="${r.id}">
          <td data-l="개통일">${md(r.ref_date)}</td>
          ${showStore ? `<td data-l="매장">${esc((DB.storeOf(r.store_id) || {}).name || '')}</td>` : ''}
          <td data-l="담당">${esc(DB.memberName(r.owner))}</td>
          <td data-l="고객">${esc(r.data.cust || '')}</td>
          <td data-l="반납 기종"><span>${esc(r.data.model || '')}${r.data.cond ? `<br><small class="muted">${esc(r.data.cond)}</small>` : ''}</span></td>
          <td data-l="경과">${r.ref_date ? (isOpen(r) ? `<span class="${days(r.ref_date, t) >= 7 ? 'late' : ''}">${days(r.ref_date, t) ? days(r.ref_date, t) + '일째' : '개통 당일'}</span>` : '') : ''}</td>
          <td data-l="수거일">${r.data.got_date ? md(r.data.got_date) : '<span class="muted">—</span>'}</td>
          <td data-l="마지막 점검">${lc ? `${badge(lc.result)} <small class="muted">${esc(dt(lc.at))} · ${esc(DB.memberName(lc.by))}</small>` : '<span class="muted">없음</span>'}</td>
          <td data-l="이번 주">${isOpen(r) ? (wk ? '<span class="ok">점검함</span>' : '<span class="late">안 함</span>') : '<span class="muted">—</span>'}</td>
          <td data-l="상태">${badge(r.status)}</td>
          ${canCheck ? `<td data-l="점검">${isOpen(r) ? `<span class="chk-btns"><button class="btn sm primary" data-got="${r.id}">수거</button><button class="btn sm" data-not="${r.id}">미수거</button></span>` : ''}</td>` : ''}
        </tr>`;
      }).join('') : `<tr><td colspan="11" class="empty">조건에 맞는 중고폰 건이 없습니다</td></tr>`;
      $$('#u-body tr[data-id]', el).forEach(tr => tr.onclick = e => { if (!e.target.closest('button')) VIEWS._openDetail(mod, tr.dataset.id); });
      $$('[data-got]', el).forEach(b => b.onclick = () => openGot(rows.find(r => r.id === b.dataset.got)));
      $$('[data-not]', el).forEach(b => b.onclick = async () => {
        b.disabled = true;
        try { const r = await DB.usedCheck(b.dataset.not, '미수거'); Object.assign(rows.find(x => x.id === r.id), r); toast('미수거로 점검했습니다', 'ok'); draw(); }
        catch (err) { b.disabled = false; toast('기록하지 못했습니다: ' + err.message, 'bad'); }
      });
    };

    // 수거: 수거일(달력) + 메모
    const openGot = r => {
      const box = drawer('수거 처리', `<form class="form" id="got-form">
        <p><b>${esc(r.data.cust || '')}</b> · ${esc(r.data.model || '')} <small class="muted">(개통 ${esc(r.ref_date || '')})</small></p>
        <div class="grid"><label class="fld"><span>수거일 *</span><input type="date" name="d" value="${t}" max="${t}" required></label>
        <label class="fld wide"><span>메모</span><input type="text" name="m" placeholder="예: 매장 방문 수거, 상태 확인함"></label></div>
        <div class="row-btns sticky"><button type="button" class="btn" data-x>취소</button><button class="btn primary">수거로 기록</button></div></form>`);
      $('[data-x]', box).onclick = closeDrawer;
      $('#got-form', box).onsubmit = async e => {
        e.preventDefault(); const f = e.target, btn = $('button.primary', f); btn.disabled = true;
        try { const x = await DB.usedCheck(r.id, '수거', f.d.value, f.m.value.trim()); Object.assign(r, x); closeDrawer(); toast('수거로 기록했습니다', 'ok'); draw(); UI.refreshCounts(); }
        catch (err) { btn.disabled = false; toast('기록하지 못했습니다: ' + err.message, 'bad'); }
      };
    };

    const sel = (id, label, cur, opts) => `<select id="${id}"><option value="">${label}</option>${opts.map(([v, n]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    el.innerHTML = `
      <div class="view-head"><p class="hint">${esc(mod.desc)}</p>
        ${DB.canWrite(mod) ? `<button class="btn" id="u-new">${icon('plus', 16)} 직접 등록</button>` : ''}</div>
      <div id="u-banner" class="wk-banner"></div>
      <div class="kpis" id="u-kpi"></div>
      <div class="filters">
        <label class="search">${icon('search', 16)}<input id="u-q" placeholder="고객명·기종 검색" value="${esc(st.q)}"></label>
        <span id="u-date"></span>
        ${sel('u-status', '상태 전체', st.status, mod.statuses.map(s => [s, s]))}
        ${showStore ? sel('u-store', '매장 전체', st.store, DB.stores.filter(s => DB.me.role === 'admin' || s.region === DB.me.region).map(s => [s.id, s.name])) : ''}
      </div>
      <div class="sum" id="u-sum"></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>개통일</th>${showStore ? '<th>매장</th>' : ''}<th>담당</th><th>고객</th><th>반납 기종</th><th>경과</th><th>수거일</th><th>마지막 점검</th><th>이번 주</th><th>상태</th>${canCheck ? '<th>점검</th>' : ''}</tr></thead><tbody id="u-body"></tbody></table></div>`;

    const bind = (id, k, ev = 'change') => { const x = $('#' + id, el); if (x) x.addEventListener(ev, () => { st[k] = x.value; draw(); }); };
    bind('u-q', 'q', 'input'); bind('u-status', 'status'); bind('u-store', 'store');
    UI.dateRange($('#u-date', el), st, draw, { label: '개통일' });
    const nb = $('#u-new', el); if (nb) nb.onclick = () => VIEWS._openForm(mod);
    draw();
    if (sub) VIEWS._openDetail(mod, sub);
  };
})();
