// 근무표 — 매장별 달력. 그날 근무 인원 / 휴무 인원 표시.
// 휴무는 점장·관리자가 직원·날짜별로 직접 지정(휴무 1건 = 한 직원의 하루).
// 근무 인원 = 매장 소속 직원 중 그날 휴무가 아닌 사람(자동).
(() => {
  const C = window.CFG;
  const { esc, $, $$, icon, badge, drawer, closeDrawer, toast, confirmBox } = UI;

  const pad = n => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];

  // 로그인 권한에 맞는 매장 목록
  function scopeStores() {
    const me = DB.me;
    if (me.role === 'admin') return C.STORES;
    if (me.role === 'manager') return C.STORES.filter(s => s.region === me.region);
    return C.STORES.filter(s => s.id === me.store_id);
  }
  // 매장 소속 직원(재직 중)
  const staffOf = sid => DB.members.filter(m => m.store_id === sid && m.active !== false);

  VIEWS.schedule = async (el, mod) => {
    const me = DB.me;
    const canEdit = me.role === 'admin' || me.role === 'manager';
    const stores = scopeStores();
    if (!stores.length) { el.innerHTML = '<div class="empty">볼 수 있는 매장이 없습니다</div>'; return; }

    const t = DB.today();
    const st = {
      store: stores.find(s => s.id === me.store_id)?.id || stores[0].id,
      y: Number(t.slice(0, 4)),
      m: Number(t.slice(5, 7)),
    };

    async function render() {
      const sid = st.store, store = DB.storeOf(sid) || {};
      const members = staffOf(sid);
      const ym = ymd(st.y, st.m, 1).slice(0, 7);

      // 이 매장·이 달의 휴무 기록
      const all = await DB.list('leave');
      const month = all.filter(r => r.store_id === sid && (r.ref_date || '').slice(0, 7) === ym);
      const offByDay = {}; // day -> [rec]
      month.forEach(r => { (offByDay[r.ref_date] = offByDay[r.ref_date] || []).push(r); });

      // 달력 칸 만들기
      const first = new Date(st.y, st.m - 1, 1);
      const startWd = first.getDay();
      const days = new Date(st.y, st.m, 0).getDate();
      const cells = [];
      for (let i = 0; i < startWd; i++) cells.push(null);
      for (let d = 1; d <= days; d++) cells.push(d);
      while (cells.length % 7) cells.push(null);

      const cellHtml = d => {
        if (!d) return '<div class="cal-cell empty"></div>';
        const day = ymd(st.y, st.m, d);
        const offs = offByDay[day] || [];
        const offN = offs.length, workN = Math.max(0, members.length - offN);
        const wd = new Date(st.y, st.m - 1, d).getDay();
        const cls = ['cal-cell'];
        if (day === t) cls.push('today');
        if (wd === 0) cls.push('sun'); if (wd === 6) cls.push('sat');
        if (canEdit) cls.push('edit');
        const chips = offs.slice(0, 4).map(r => `<span class="off-chip">${esc(r.data?.name || DB.memberName(r.owner))}${r.data?.cat && r.data.cat !== '정기 휴무' ? `<i>${esc(shortCat(r.data.cat))}</i>` : ''}</span>`).join('');
        return `<div class="${cls.join(' ')}" data-day="${day}">
          <div class="cal-d">${d}</div>
          <div class="cal-sum"><b class="work">근무 ${workN}</b>${offN ? `<b class="off">휴무 ${offN}</b>` : ''}</div>
          <div class="cal-chips">${chips}${offs.length > 4 ? `<span class="off-chip more">+${offs.length - 4}</span>` : ''}</div>
        </div>`;
      };

      el.innerHTML = `
        <div class="sched-bar">
          <div class="sched-month">
            <button class="icon-btn" data-mv="-1" aria-label="이전 달">${icon('x').replace('M6 6l12 12M18 6L6 18', 'M15 6l-6 6 6 6')}</button>
            <b>${st.y}년 ${st.m}월</b>
            <button class="icon-btn" data-mv="1" aria-label="다음 달">${icon('x').replace('M6 6l12 12M18 6L6 18', 'M9 6l6 6-6 6')}</button>
            <button class="btn sm" data-today>이번 달</button>
          </div>
          <label class="sched-store">매장
            <select data-store ${stores.length === 1 ? 'disabled' : ''}>
              ${stores.map(s => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(s.region)} · ${esc(s.name)}</option>`).join('')}
            </select>
          </label>
        </div>

        <div class="sched-info">
          소속 직원 <b>${members.length}명</b>
          ${canEdit ? '· 날짜를 누르면 그날 휴무를 지정·해제할 수 있습니다' : '· 보기 전용입니다'}
          ${members.length === 0 ? '<span class="badge red">이 매장에 등록된 직원이 없습니다</span>' : ''}
        </div>

        <div class="cal">
          <div class="cal-head">${WD.map((w, i) => `<div class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('')}</div>
          <div class="cal-grid">${cells.map(cellHtml).join('')}</div>
        </div>`;

      $('[data-mv="-1"]', el).onclick = () => { st.m--; if (st.m < 1) { st.m = 12; st.y--; } render(); };
      $('[data-mv="1"]', el).onclick = () => { st.m++; if (st.m > 12) { st.m = 1; st.y++; } render(); };
      $('[data-today]', el).onclick = () => { st.y = Number(t.slice(0, 4)); st.m = Number(t.slice(5, 7)); render(); };
      const sel = $('[data-store]', el); if (sel) sel.onchange = e => { st.store = e.target.value; render(); };
      $$('.cal-cell[data-day]', el).forEach(c => { c.onclick = () => openDay(c.dataset.day); });
    }

    function shortCat(c) {
      return { '연차': '연차', '오전 반차': '오전반차', '오후 반차': '오후반차', '병가': '병가', '기타': '기타' }[c] || c;
    }

    // 하루 상세 — 직원별 근무/휴무
    async function openDay(day) {
      const sid = st.store, store = DB.storeOf(sid) || {};
      const members = staffOf(sid);
      const cats = mod.leaveCats || ['정기 휴무', '연차', '오전 반차', '오후 반차', '병가', '기타'];
      const all = await DB.list('leave');
      const offs = all.filter(r => r.store_id === sid && r.ref_date === day);
      const offBy = {}; offs.forEach(r => { offBy[r.data?.uid || r.owner] = r; });

      const d = new Date(day);
      const title = `${esc(store.name || '')} · ${day.slice(5).replace('-', '월 ')}일(${WD[d.getDay()]})`;

      const rowHtml = m => {
        const rec = offBy[m.uid];
        const off = !!rec;
        return `<div class="day-row ${off ? 'is-off' : ''}" data-uid="${m.uid}">
          <div class="day-who"><b>${esc(m.name)}</b><small>${esc(C.ROLES[m.role]?.name || '')}</small></div>
          <div class="day-state">${off ? `<span class="badge red">휴무</span>` : `<span class="badge green">근무</span>`}</div>
          ${canEdit ? (off
            ? `<select data-cat>${cats.map(c => `<option ${c === (rec.data?.cat || '정기 휴무') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
               <button class="btn sm" data-set="work">근무로</button>`
            : `<button class="btn sm primary" data-set="off">휴무 지정</button>`) : ''}
        </div>`;
      };

      const workN = members.filter(m => !offBy[m.uid]).length;
      const body = drawer(title, `
        <div class="day-top"><b class="work">근무 ${workN}명</b> <b class="off">휴무 ${offs.length}명</b></div>
        ${members.length ? `<div class="day-list">${members.map(rowHtml).join('')}</div>`
          : '<p class="muted">이 매장에 등록된 직원이 없습니다. 관리자가 직원·권한에서 먼저 등록해야 합니다.</p>'}
      `, { onClose: render });

      if (!canEdit) return;
      $$('.day-row', body).forEach(row => {
        const uid = row.dataset.uid, m = members.find(x => x.uid === uid), rec = offBy[uid];
        const setBtn = $('[data-set]', row);
        if (setBtn) setBtn.onclick = async () => {
          setBtn.disabled = true;
          try {
            if (setBtn.dataset.set === 'off') {
              const cat = '정기 휴무';
              await DB.save('leave', { status: '휴무', ref_date: day, store_id: sid, data: { uid, name: m.name, cat } });
              toast(`${m.name} 휴무로 지정했습니다`, 'ok');
            } else {
              await DB.remove(rec.id);
              toast(`${m.name} 근무로 되돌렸습니다`, 'ok');
            }
            openDay(day); // 다시 그림
          } catch (e) { console.error(e); toast('처리하지 못했습니다', 'err'); setBtn.disabled = false; }
        };
        const catSel = $('[data-cat]', row);
        if (catSel && rec) catSel.onchange = async () => {
          await DB.save('leave', { ...rec, data: { ...rec.data, cat: catSel.value } });
          toast('휴무 종류를 바꿨습니다', 'ok');
        };
      });
    }

    await render();
  };
})();
