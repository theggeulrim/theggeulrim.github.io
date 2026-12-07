// 오늘의 할 일(달력, 전원 공개) · 전체 판매 현황(권한자) · 할 일 알림
(() => {
  const C = window.CFG;
  const { esc, $, $$, won, md, icon, badge, toast, drawer, closeDrawer } = UI;
  const crm = () => DB.modOf('crm');
  const storeName = id => (DB.storeOf(id) || {}).name || '';
  const WD = ['일', '월', '화', '수', '목', '금', '토'];

  // ── 할 일 한 줄 ─────────────────────────────
  function todoLine(t, today) {
    const st = t.done ? '<span class="badge green">완료</span>' : t.date < today ? `<span class="badge red">지남 ${Math.round((new Date(today) - new Date(t.date)) / 864e5)}일</span>` : t.date === today ? '<span class="badge blue">오늘</span>' : '<span class="badge amber">예정</span>';
    const mine = t.owner === DB.me.uid;
    return `<div class="todo ${t.done ? 'done' : ''}" data-sale="${t.sale}" data-key="${t.key}">
      <div class="todo-main">${st} <b>${esc(t.title)}</b>
        <small>${esc(t.cust)}${t.phone ? ` · <a href="tel:${esc(t.phone)}">${esc(t.phone)}</a>` : ''} · ${esc(t.model)} · 개통 ${md(t.opened)}</small>
        <small class="muted">${mine ? '<b class="me-tag">내 담당</b> ' : ''}${esc(DB.memberName(t.owner))} · ${esc(storeName(t.store_id))}${t.done ? ` · ${esc(DB.memberName(t.done.by))} 처리` : ''}</small></div>
      <div class="todo-btns"><button class="btn sm ${t.done ? '' : 'primary'}" data-done>${t.done ? '완료 취소' : '완료'}</button>
        <button class="btn sm" data-sale-open>판매건</button></div></div>`;
  }

  // ── 할 일 판(홈·할 일 화면 같이 씀) ─────────────
  // opts.compact: 홈에서 작게
  VIEWS._todoBoard = async (box, opts = {}) => {
    const today = DB.today();
    const st = VIEWS._todoBoard.state;
    if (!st.month) st.month = today.slice(0, 7);
    if (!st.day) st.day = today;
    const all = await DB.todos();

    const draw = () => {
      const list = all.filter(t => (!st.mine || t.owner === DB.me.uid) && (!st.store || t.store_id === st.store));
      const [y, m] = st.month.split('-').map(Number);
      const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
      const byDay = {};
      list.forEach(t => { if (t.date.slice(0, 7) === st.month) (byDay[t.date] ||= []).push(t); });
      const late = list.filter(t => !t.done && t.date < today).sort((a, b) => a.date.localeCompare(b.date));
      const dayList = list.filter(t => t.date === st.day).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0));
      const cells = [];
      for (let i = 0; i < first; i++) cells.push('<div class="cal-d empty"></div>');
      for (let d = 1; d <= days; d++) {
        const ds = `${st.month}-${String(d).padStart(2, '0')}`, ts = byDay[ds] || [];
        const open = ts.filter(t => !t.done).length, done = ts.length - open;
        cells.push(`<button class="cal-d ${ds === today ? 'today' : ''} ${ds === st.day ? 'sel' : ''} ${(first + d - 1) % 7 === 0 ? 'sun' : ''}" data-day="${ds}">
          <span>${d}</span>${open ? `<b class="${ds < today ? 'late' : ''}">${open}</b>` : ''}${done ? `<i>✓${done}</i>` : ''}</button>`);
      }
      box.innerHTML = `
        <div class="todo-head">
          <h3>${icon('calendar')} 오늘의 할 일 <small class="muted">전 직원 공개 · 누구든 처리 가능</small></h3>
          <div class="todo-filters">
            <label class="chk"><input type="checkbox" id="td-mine" ${st.mine ? 'checked' : ''}> 내 담당만</label>
            <select id="td-store"><option value="">매장 전체</option>${DB.stores.map(s => `<option value="${s.id}" ${s.id === st.store ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
            ${opts.compact ? '<a class="btn sm" href="#/todo">크게 보기</a>' : ''}
          </div></div>
        <div class="todo-wrap">
          <div class="todo-list">
            ${st.day === today && late.length ? `<h4 class="late-h">기한 지난 미완료 ${late.length}건</h4>${late.slice(0, opts.compact ? 5 : 100).map(t => todoLine(t, today)).join('')}${opts.compact && late.length > 5 ? `<a class="more" href="#/todo">나머지 ${late.length - 5}건 보기 ›</a>` : ''}` : ''}
            <h4>${st.day === today ? '오늘' : md(st.day)} (${WD[new Date(st.day + 'T00:00:00').getDay()]}) ${dayList.length}건</h4>
            ${dayList.map(t => todoLine(t, today)).join('') || '<p class="muted">이 날 할 일이 없습니다</p>'}
          </div>
          <div class="cal">
            <div class="cal-head"><button class="icon-btn" data-mon="-1" aria-label="지난 달">‹</button><b>${y}년 ${m}월</b><button class="icon-btn" data-mon="1" aria-label="다음 달">›</button>
              ${st.month !== today.slice(0, 7) || st.day !== today ? '<button class="btn sm" data-today>오늘</button>' : ''}</div>
            <div class="cal-grid">${WD.map(w => `<div class="cal-w">${w}</div>`).join('')}${cells.join('')}</div>
            <p class="cal-help"><b class="dot"></b> 남은 할 일 수 · <i>✓</i> 완료</p>
          </div>
        </div>`;

      $('#td-mine', box).onchange = e => { st.mine = e.target.checked; draw(); };
      $('#td-store', box).onchange = e => { st.store = e.target.value; draw(); };
      $$('[data-day]', box).forEach(b => b.onclick = () => { st.day = b.dataset.day; draw(); });
      $$('[data-mon]', box).forEach(b => b.onclick = () => { const d = new Date(y, m - 1 + +b.dataset.mon, 1); st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; draw(); });
      const tb = $('[data-today]', box); if (tb) tb.onclick = () => { st.month = today.slice(0, 7); st.day = today; draw(); };
      $$('.todo', box).forEach(row => {
        const t = all.find(x => x.sale === row.dataset.sale && x.key === row.dataset.key);
        $('[data-done]', row).onclick = async () => {
          try {
            await DB.todoDone(t.sale, t.key, !t.done);
            t.done = t.done ? null : { at: new Date().toISOString(), by: DB.me.uid };
            toast(t.done ? '완료 처리했습니다' : '완료를 취소했습니다', 'ok'); draw(); UI.refreshCounts();
          } catch (e) { toast('처리하지 못했습니다: ' + e.message, 'bad'); }
        };
        $('[data-sale-open]', row).onclick = () => VIEWS._openDetail(crm(), t.sale);
      });
    };
    draw();
  };
  VIEWS._todoBoard.state = { mine: false, store: '' };

  // ── 오늘의 할 일 화면 ─────────────────────────
  VIEWS.todo = async (el, mod) => {
    const canAsk = 'Notification' in window && Notification.permission === 'default';
    el.innerHTML = `<div class="view-head"><p class="hint">${esc(mod.desc)}</p>
        ${canAsk ? `<button class="btn" id="noti-on">${icon('megaphone', 16)} 이 기기에서 알림 받기</button>` : ''}</div>
      <div class="card" id="todo-board"></div>`;
    const nb = $('#noti-on', el);
    if (nb) nb.onclick = async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? '알림을 켰습니다. 사내망을 열 때 내 담당 할 일을 알려 드립니다' : '알림이 꺼져 있습니다', p === 'granted' ? 'ok' : ''); UI.route(); };
    await VIEWS._todoBoard($('#todo-board', el));
  };

  // ── 내 할 일 알림(접속할 때 한 번) ───────────────
  // 앱이 꺼져 있을 때 휴대폰 알림은 앱 만들 때 붙임(웹 푸시·앱 푸시)
  VIEWS._myDue = async () => {
    const t = DB.today();
    return (await DB.todos()).filter(x => x.owner === DB.me.uid && !x.done && x.date <= t);
  };
  VIEWS._notifyDue = async () => {
    const due = await VIEWS._myDue(); if (!due.length) return;
    const key = 'ggr-noti-' + DB.me.uid + '-' + DB.today();
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    const msg = `내 담당 할 일 ${due.length}건 (예: ${due[0].cust} ${due[0].title})`;
    toast(msg);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { const n = new Notification('더끌림 사내망 · 오늘의 할 일', { body: msg }); n.onclick = () => { window.focus(); UI.go('todo'); }; } catch (e) {}
    }
  };

  // ── 전체 판매 현황(관리자·점장) ─────────────────
  VIEWS.salesAll = async (el, mod) => {
    const st = (VIEWS.salesAll.state ||= { from: '', to: '', region: '', store: '', owner: '', type: '', status: '', q: '', group: 'store' });
    const t = DB.today();
    const [rows, hcs] = await Promise.all([DB.list('sale'), DB.list('happycall')]);
    const hcSet = new Set(hcs.map(h => h.data.sale));
    const isAdmin = DB.seesAll();
    const stores = DB.stores.filter(s => isAdmin || s.region === DB.me.region);
    const owners = [...new Set(rows.map(r => r.owner))].map(u => ({ u, n: DB.memberName(u) })).sort((a, b) => a.n.localeCompare(b.n));

    const filtered = () => {
      const q = st.q.toLowerCase();
      return rows.filter(r => UI.inRange(r.ref_date, st)
        && (!st.region || DB.regionOf(r.store_id) === st.region) && (!st.store || r.store_id === st.store)
        && (!st.owner || r.owner === st.owner) && (!st.type || r.data.type === st.type) && (!st.status || r.status === st.status)
        && (!q || JSON.stringify(r.data).toLowerCase().includes(q) || DB.memberName(r.owner).includes(q)))
        .sort((a, b) => (b.ref_date || '').localeCompare(a.ref_date || '') || b.created_at.localeCompare(a.created_at));
    };
    const todoCell = (r, k) => { const x = DB.todosOf(r).find(y => y.key === k); if (!r.data[k]) return '<span class="muted">—</span>';
      return `${esc(r.data[k])}<br><small class="${x && x.done ? 'ok' : x && x.date < t ? 'late' : 'muted'}">${x ? md(x.date) : ''}${x && x.done ? ' 완료' : ''}</small>`; };
    const COLS = [
      ['개통일', r => md(r.ref_date)], ['매장', r => esc(storeName(r.store_id))], ['담당', r => esc(DB.memberName(r.owner))],
      ['고객', r => esc(r.data.cust || '')], ['유형', r => esc(r.data.type || '')], ['모델', r => esc(r.data.model || '')],
      ['요금제', r => esc(r.data.plan || '')], ['약정', r => esc(r.data.contract || '') || '<span class="muted">—</span>'],
      ['부가서비스', r => (r.data.addons || []).map(a => `<span class="chip">${esc(a)}</span>`).join('') || '<span class="muted">—</span>'],
      ['전략요금제', r => (r.data.splans || []).map(a => `<span class="chip">${esc(a)}</span>`).join('') || '<span class="muted">—</span>'],
      ['포인트', r => { const p = DB.salePoints(r); return p ? `<b>${p}</b>` : '<span class="muted">—</span>'; }],
      ['유통망지원금', r => r.data.daenap_official ? won(r.data.daenap_official) : '<span class="muted">—</span>'],
      ['기타대납', r => r.data.daenap_etc ? won(r.data.daenap_etc) : '<span class="muted">—</span>'],
      ['중고폰', r => r.data.used_model ? `${esc(r.data.used_model)}${r.data.used_cond ? `<br><small class="muted">${esc(r.data.used_cond)}</small>` : ''}` : '<span class="muted">—</span>'],
      ['3개월', r => todoCell(r, 'plan3')], ['6개월', r => todoCell(r, 'plan6')],
      ['기타 약속', r => { const ps = DB.todosOf(r).filter(x => x.key.startsWith('e')); if (!ps.length) return '<span class="muted">—</span>'; const open = ps.filter(x => !x.done).length; return `${ps.length}건${open ? ` <small class="${ps.some(x => !x.done && x.date < t) ? 'late' : 'muted'}">남음 ${open}</small>` : ' <small class="ok">완료</small>'}`; }],
      ['해피콜', r => hcSet.has(r.id) ? '<span class="ok">올림</span>' : '<span class="muted">없음</span>'],
      ['상태', r => badge(r.status)],
    ];
    // 표는 자주 보는 핵심 칸만(가로 스크롤 제거). 나머지 칸은 줄을 누르면 상세에서 보고, 엑셀 저장엔 COLS 전부 들어감.
    const MAIN = [0, 1, 2, 3, 4, 5, 10, 18].map(i => COLS[i]); // 개통일·매장·담당·고객·유형·모델·포인트·상태

    const draw = () => {
      const list = filtered(), ok = list.filter(r => r.status === '개통');
      const cnt = k => ok.filter(r => r.data.type === k).length;
      const dn = ok.reduce((a, r) => a + (Number(r.data.daenap) || 0), 0);
      const pts = Math.round(ok.reduce((a, r) => a + DB.salePoints(r), 0) * 10) / 10;
      const addon = ok.filter(r => (r.data.addons || []).length).length;
      const openTodo = list.flatMap(DB.todosOf).filter(x => !x.done && x.date <= t).length;
      $('#sa-kpi', el).innerHTML = [
        ['개통', ok.length + '건'], ['개통취소', (list.length - ok.length) + '건'],
        ['번호이동 · 기기변경 · 신규', `${cnt('번호이동')} · ${cnt('기기변경')} · ${cnt('신규')}`],
        ['대납 합계', won(dn) || '0원'], ['적립 포인트', pts + '포인트'], ['부가서비스 가입', ok.length ? `${addon}건 (${Math.round(addon / ok.length * 100)}%)` : '0건'],
        ['중고폰 반납', ok.filter(r => r.data.used_model).length + '건'], ['해피콜 없음', ok.filter(r => !hcSet.has(r.id)).length + '건'],
        ['처리할 할 일', openTodo + '건'],
      ].map(([k, v]) => `<div class="kpi"><small>${k}</small><b>${v}</b></div>`).join('');

      // 지역별·매장별·담당별 묶음
      const gk = st.group === 'region' ? (r => DB.regionOf(r.store_id)) : st.group === 'store' ? (r => r.store_id) : (r => r.owner);
      const gn = st.group === 'region' ? (x => x) : st.group === 'store' ? storeName : DB.memberName;
      const gHead = st.group === 'region' ? '지역' : st.group === 'store' ? '매장' : '담당';
      const g = {};
      ok.forEach(r => { const k = gk(r); const x = (g[k] ||= { n: 0, mnp: 0, chg: 0, dn: 0, pt: 0, add: 0 }); x.n++; if (r.data.type === '번호이동') x.mnp++; if (r.data.type === '기기변경') x.chg++; x.dn += Number(r.data.daenap) || 0; x.pt += DB.salePoints(r); if ((r.data.addons || []).length) x.add++; });
      const ga = Object.entries(g).sort((a, b) => b[1].n - a[1].n);
      $('#sa-group', el).innerHTML = ga.length ? `<table class="tbl mini"><thead><tr><th>${gHead}</th><th>개통</th><th>번호이동</th><th>기기변경</th><th>대납 합계</th><th>적립 포인트</th><th>부가 가입</th></tr></thead><tbody>
        ${ga.map(([k, x]) => `<tr data-g="${k}"><td>${esc(gn(k))}</td><td><b>${x.n}</b></td><td>${x.mnp}</td><td>${x.chg}</td><td>${won(x.dn) || '—'}</td><td><b>${Math.round(x.pt * 10) / 10}</b></td><td>${x.add}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">개통 건이 없습니다</p>';
      $$('#sa-group tr[data-g]', el).forEach(tr => tr.onclick = () => { st[st.group === 'region' ? 'region' : st.group === 'store' ? 'store' : 'owner'] = tr.dataset.g; UI.route(); });

      $('#sa-sum', el).innerHTML = `<b>${list.length}</b>건 표시`;
      $('#sa-body', el).innerHTML = list.length ? list.map(r => `<tr data-id="${r.id}">${MAIN.map(([l, f]) => `<td data-l="${l}">${f(r)}</td>`).join('')}<td class="detail-go">자세히 ›</td></tr>`).join('')
        : `<tr><td colspan="${MAIN.length + 1}" class="empty">조건에 맞는 판매건이 없습니다</td></tr>`;
      $$('#sa-body tr[data-id]', el).forEach(tr => tr.onclick = () => VIEWS._openDetail(crm(), tr.dataset.id));
    };

    const sel = (id, label, cur, opts) => `<select id="${id}"><option value="">${label}</option>${opts.map(([v, n]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    el.innerHTML = `
      <div class="view-head"><p class="hint">${esc(mod.desc)}</p><button class="btn" id="sa-csv">${icon('upload', 16)} 엑셀로 저장</button></div>
      <div class="filters">
        <label class="search">${icon('search', 16)}<input id="sa-q" placeholder="고객명·모델·요금제·담당 검색" value="${esc(st.q)}"></label>
        <span id="sa-date"></span>
        ${isAdmin ? sel('sa-region', '지역 전체', st.region, C.REGIONS.map(r => [r, r])) : ''}
        ${sel('sa-store', '매장 전체', st.store, stores.filter(s => !st.region || s.region === st.region).map(s => [s.id, s.name]))}
        ${sel('sa-owner', '담당 전체', st.owner, owners.map(o => [o.u, o.n]))}
        ${sel('sa-type', '유형 전체', st.type, ['번호이동', '기기변경', '신규', '2nd'].map(x => [x, x]))}
        ${sel('sa-status', '상태 전체', st.status, [['개통', '개통'], ['개통취소', '개통취소']])}
        <button class="btn sm" id="sa-reset">조건 지우기</button>
      </div>
      <div class="kpis" id="sa-kpi"></div>
      <div class="card"><h3>묶어 보기
        <span class="seg">${isAdmin ? `<button class="${st.group === 'region' ? 'on' : ''}" data-grp="region">지역별</button>` : ''}<button class="${st.group === 'store' ? 'on' : ''}" data-grp="store">매장별</button><button class="${st.group === 'owner' ? 'on' : ''}" data-grp="owner">담당별</button></span>
        <small class="muted">줄을 누르면 그 매장·담당만 봄</small></h3><div id="sa-group"></div></div>
      <div class="sum" id="sa-sum"></div>
      <div class="table-wrap wide-tbl slim"><table class="tbl"><thead><tr>${MAIN.map(([l]) => `<th>${l}</th>`).join('')}<th></th></tr></thead><tbody id="sa-body"></tbody></table></div>`;

    const bind = (id, k, ev = 'change') => { const x = $('#' + id, el); if (x) x.addEventListener(ev, () => { st[k] = x.value; if (k === 'region') { st.store = ''; UI.route(); } else draw(); }); };
    bind('sa-q', 'q', 'input'); bind('sa-region', 'region'); bind('sa-store', 'store'); bind('sa-owner', 'owner'); bind('sa-type', 'type'); bind('sa-status', 'status');
    $('#sa-reset', el).onclick = () => { Object.assign(st, { from: '', to: '', region: '', store: '', owner: '', type: '', status: '', q: '' }); UI.route(); };
    UI.dateRange($('#sa-date', el), st, draw, { label: '개통일' });
    $$('[data-grp]', el).forEach(b => b.onclick = () => { st.group = b.dataset.grp; UI.route(); });
    $('#sa-csv', el).onclick = () => {
      const strip = h => String(h).replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
      const lines = [COLS.map(c => c[0]), ...filtered().map(r => COLS.map(([, f]) => strip(f(r))))];
      const csv = '﻿' + lines.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `판매현황_${t}.csv`; a.click();
      DB.log('판매 현황 엑셀 저장', 'sale', null, { count: lines.length - 1 });
    };
    draw();
  };
})();
