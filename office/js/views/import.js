// 전산 자료 올리기 — 클라우드PC에서 꺼낸 엑셀·CSV를 사내망 자료와 맞춰 넣는 화면
// ① 정책표: 정책 추출기 CSV → 회사 수수료 표로 저장(kind 'policyset')
// ② 개통 대조: 전산 개통 엑셀 ↔ 판매 입력 대조(파일은 저장하지 않음)
// ③ 재고 갱신: 전산 재고 엑셀 → 재고 현황 일괄 추가·수정(일련번호 기준)
(() => {
  const { esc, $, $$, won, md, icon, badge, toast, confirmBox } = UI;
  const C = window.CFG;
  const MAPKEY = 'ggr-import-map';

  // ── 파일 읽기 ─────────────────────────────
  // 엑셀 읽기 도구는 이 화면을 처음 열 때만 불러옴
  let xlsxP = null;
  const loadXlsx = () => xlsxP ||= new Promise((ok, no) => {
    if (window.XLSX) return ok(window.XLSX);
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = () => ok(window.XLSX); s.onerror = () => { xlsxP = null; no(new Error('엑셀 읽기 도구를 불러오지 못했습니다(인터넷 연결 확인)')); };
    document.head.appendChild(s);
  });

  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // 결과: { name, header:[], rows:[[...]] } — 머리글은 앞쪽 15줄 중 칸이 3개 이상 찬 첫 줄
  async function readFile(file) {
    let grid;
    if (/\.xlsx?$/i.test(file.name)) {
      const X = await loadXlsx();
      const wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      grid = X.utils.sheet_to_json(ws, { header: 1, raw: false, dateNF: 'yyyy-mm-dd', defval: '' });
    } else {
      const buf = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      if (text.includes('�')) text = new TextDecoder('euc-kr').decode(buf);   // 전산 CSV는 한글 옛 형식인 경우가 많음
      grid = parseCsv(text.replace(/^﻿/, ''));
    }
    grid = grid.map(r => r.map(v => String(v == null ? '' : v).trim()));
    let h = grid.slice(0, 15).findIndex(r => r.filter(Boolean).length >= 3);
    if (h < 0) h = 0;
    const header = (grid[h] || []).map((v, i) => v || `${i + 1}번째 칸`);
    const rows = grid.slice(h + 1).filter(r => r.some(Boolean));
    return { name: file.name, header, rows };
  }

  // ── 칸 맞추기 ─────────────────────────────
  // 칸 이름에 이 낱말이 들어 있으면 자동으로 고름. 고른 값은 이 브라우저에 기억
  const guess = (header, words) => {
    const n = s => s.replace(/\s/g, '').toLowerCase();
    for (const w of words) { const i = header.findIndex(h => n(h).includes(n(w))); if (i >= 0) return i; }
    return -1;
  };
  const memMap = () => { try { return JSON.parse(localStorage.getItem(MAPKEY)) || {}; } catch (e) { return {}; } };
  function initMap(tab, header, FIELDS) {
    const saved = (memMap()[tab] || {});
    const m = {};
    FIELDS.forEach(f => {
      const byName = saved[f.k] ? header.indexOf(saved[f.k]) : -1;
      m[f.k] = byName >= 0 ? byName : guess(header, f.w);
    });
    return m;
  }
  function rememberMap(tab, header, map) {
    const all = memMap(); all[tab] = {};
    Object.entries(map).forEach(([k, i]) => { if (i >= 0) all[tab][k] = header[i]; });
    localStorage.setItem(MAPKEY, JSON.stringify(all));
  }
  const mapForm = (FIELDS, header, map) => `<div class="imp-map">${FIELDS.map(f => `
    <label><span>${esc(f.label)}${f.req ? ' <b class="req">*</b>' : ''}</span>
      <select data-map="${f.k}"><option value="-1">— 없음 —</option>${header.map((h, i) => `<option value="${i}" ${map[f.k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>`;
  const bindMap = (el, map, onChange) => $$('[data-map]', el).forEach(s => s.onchange = () => { map[s.dataset.map] = Number(s.value); onChange(); });
  const pick = (row, map, k) => map[k] >= 0 ? (row[map[k]] || '').trim() : '';

  // ── 값 다듬기 ─────────────────────────────
  const num = s => { const v = String(s || '').replace(/[^\d.-]/g, ''); return v ? Math.round(Number(v)) : null; };
  function toDate(s) {
    s = String(s || '').trim(); if (!s) return '';
    let m = s.match(/(\d{4})[-./년\s]*(\d{1,2})[-./월\s]*(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{2})[-./](\d{1,2})[-./](\d{1,2})$/);
    if (m) return `20${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{8})$/); if (m) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    if (/^\d{5}$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5); return d.toISOString().slice(0, 10); }  // 엑셀 날짜 숫자
    return '';
  }
  function normType(s) {
    const x = String(s || '').replace(/\s/g, '').toUpperCase();
    if (!x) return '';
    if (/MNP|번호이동|번이/.test(x)) return '번호이동';
    if (/기기변경|기변|보상/.test(x)) return '기기변경';
    if (/2ND|세컨/.test(x)) return '2nd';
    if (/신규|010|USIM/.test(x)) return '신규';
    return s;
  }
  const last4 = s => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; };
  const normName = s => String(s || '').replace(/[\s*＊]/g, '');
  // 가린 이름(홍*동)도 맞도록 같은 자리 글자만 비교
  const sameName = (a, b) => {
    const x = String(a || '').replace(/\s/g, ''), y = String(b || '').replace(/\s/g, '');
    if (!x || !y || x.length !== y.length) return false;
    return [...x].every((c, i) => c === y[i] || c === '*' || y[i] === '*' || c === '＊' || y[i] === '＊');
  };
  function findStore(s) {
    const x = String(s || '').replace(/\s|점$|매장$/g, '');
    if (!x) return null;
    return DB.stores.find(st => st.name.replace(/\s/g, '') === x) || DB.stores.find(st => x.includes(st.name.replace(/\s/g, '')) || st.name.replace(/\s/g, '').includes(x)) || null;
  }
  const storeName = id => (DB.storeOf(id) || {}).name || '';

  function downloadCsv(name, lines) {
    const csv = '﻿' + lines.map(l => l.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name; a.click();
  }

  // 파일 고르기 상자(끌어다 놓기 포함)
  function dropBox(host, hint, onFile) {
    host.innerHTML = `<label class="imp-drop">${icon('upload', 22)}<b>파일을 끌어다 놓거나 눌러서 고르기</b><small>${esc(hint)}</small>
      <input type="file" accept=".csv,.xlsx,.xls,.txt" hidden></label>`;
    const box = $('.imp-drop', host), inp = $('input', host);
    const go = async f => { if (!f) return; box.classList.add('busy'); try { onFile(await readFile(f)); } catch (e) { toast(e.message, 'bad'); } finally { box.classList.remove('busy'); inp.value = ''; } };
    inp.onchange = () => go(inp.files[0]);
    box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); go(e.dataTransfer.files[0]); };
  }

  // ══ ① 정책표 ═══════════════════════════════
  const P_FIELDS = [
    { k: 'type', label: '가입유형', req: 1, w: ['가입유형', '유형', '구분'] },
    { k: 'amount', label: '지급액', req: 1, w: ['지급액', '금액', '단가', '수수료'] },
    { k: 'model', label: '모델', w: ['모델', '단말', '기종'] },
    { k: 'plan', label: '요금제', w: ['요금제', '요금'] },
    { k: 'cond', label: '지급 조건', w: ['지급조건', '조건'] },
    { k: 'title', label: '정책명(장 제목)', w: ['정책명', '제목', '정책'] },
    { k: 'period', label: '정책 기간', w: ['정책기간', '기간'] },
    { k: 'channel', label: '대상 채널', w: ['대상채널', '채널'] },
    { k: 'page', label: '쪽 번호', w: ['슬라이드', '쪽', '페이지', '번호'] },
    { k: 'note', label: '비고', w: ['비고', '메모'] },
  ];

  async function policyTab(el) {
    const st = policyTab.st ||= { file: null, map: null, name: '', from: '', to: '' };
    const saved = (await DB.list('policyset')).sort((a, b) => (b.ref_date || '').localeCompare(a.ref_date || '') || b.created_at.localeCompare(a.created_at));

    el.innerHTML = `
      <div class="card"><h3>정책표 올리기 <small class="muted">정책 추출기가 만든 '…_정책표.csv' 또는 직접 정리한 엑셀</small></h3>
        <div id="p-drop"></div><div id="p-work"></div></div>
      <div class="card"><h3>저장된 정책표 <small class="muted">${saved.length}개 · 새 정책표의 적용 기간이 겹치면 최신 것이 우선</small></h3>
        ${saved.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>적용 기간</th><th>정책표 이름</th><th>줄 수</th><th>올린 날</th><th></th></tr></thead><tbody>
        ${saved.map(r => `<tr data-pid="${r.id}"><td data-l="적용 기간">${esc(r.ref_date || '')}${r.data.to ? ' ~ ' + esc(r.data.to) : ' ~'}</td><td data-l="이름"><b>${esc(r.data.title)}</b><br><small class="muted">${esc(r.data.file || '')}</small></td>
          <td data-l="줄 수">${(r.data.rows || []).length}줄</td><td data-l="올린 날">${md(r.created_at.slice(0, 10))} · ${esc(DB.memberName(r.owner))}</td>
          <td><button class="btn sm" data-pview="${r.id}">보기</button> <button class="btn sm danger" data-pdel="${r.id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted">아직 저장한 정책표가 없습니다.</p>'}</div>`;

    $$('[data-pview]', el).forEach(b => b.onclick = () => {
      const r = saved.find(x => x.id === b.dataset.pview);
      UI.drawer(r.data.title, policyTable(r.data.rows) + `<p class="hint">적용 ${esc(r.ref_date || '')} ~ ${esc(r.data.to || '')} · 원본 파일 ${esc(r.data.file || '')}</p>`, { wide: true });
    });
    $$('[data-pdel]', el).forEach(b => b.onclick = async () => {
      const r = saved.find(x => x.id === b.dataset.pdel);
      if (!await confirmBox(`'${r.data.title}' 정책표(${r.data.rows.length}줄)를 지울까요? 되돌릴 수 없습니다.`, '삭제')) return;
      await DB.remove(r.id); toast('삭제했습니다'); UI.route();
    });

    const work = () => {
      const w = $('#p-work', el);
      if (!st.file) { w.innerHTML = ''; return; }
      const { header, rows } = st.file, map = st.map;
      const ok = map.type >= 0 && map.amount >= 0;
      const out = ok ? policyRows(rows, map) : [];
      const bad = ok ? rows.length - out.length : 0;
      w.innerHTML = `
        <p class="imp-file">${icon('file', 16)} <b>${esc(st.file.name)}</b> · ${rows.length}줄 <button class="btn sm" id="p-clear">다른 파일</button></p>
        <h4>칸 맞추기 <small class="muted">파일의 어느 칸이 무엇인지 골라 주세요(다음부터 기억)</small></h4>
        ${mapForm(P_FIELDS, header, map)}
        ${ok ? `
        <h4>미리 보기 <small class="muted">저장될 ${out.length}줄${bad ? ` · 지급액이 숫자가 아니라 뺀 줄 ${bad}개` : ''}</small></h4>
        ${policyTable(out.slice(0, 50))}${out.length > 50 ? `<p class="muted">… 외 ${out.length - 50}줄</p>` : ''}
        <div class="imp-save">
          <label><span>정책표 이름 <b class="req">*</b></span><input id="p-name" value="${esc(st.name)}" placeholder="예: 강북 정책모음집 6차"></label>
          <label><span>적용 시작일 <b class="req">*</b></span><input type="date" id="p-from" value="${esc(st.from)}"></label>
          <label><span>적용 종료일</span><input type="date" id="p-to" value="${esc(st.to)}"></label>
          <button class="btn primary" id="p-save" ${out.length ? '' : 'disabled'}>정책표 저장</button>
        </div>` : '<p class="warn">가입유형과 지급액 칸을 골라야 미리 보기가 나옵니다.</p>'}`;
      $('#p-clear', w).onclick = () => { st.file = null; work(); };
      bindMap(w, map, () => { rememberMap('policy', header, map); work(); });
      const nm = $('#p-name', w); if (!nm) return;
      nm.oninput = () => st.name = nm.value; $('#p-from', w).onchange = e => st.from = e.target.value; $('#p-to', w).onchange = e => st.to = e.target.value;
      $('#p-save', w).onclick = async () => {
        if (!st.name.trim() || !st.from) return toast('정책표 이름과 적용 시작일을 넣어 주세요', 'bad');
        if (st.to && st.to < st.from) return toast('종료일이 시작일보다 앞입니다', 'bad');
        await DB.save('policyset', { status: '사용', ref_date: st.from, store_id: DB.me.store_id,
          data: { title: st.name.trim(), to: st.to, file: st.file.name, rows: out } });
        toast(`정책표 ${out.length}줄을 저장했습니다`, 'ok');
        Object.assign(st, { file: null, name: '', from: '', to: '' }); UI.route();
      };
    };

    dropBox($('#p-drop', el), 'CSV(정책 추출기 결과)·엑셀', f => {
      st.file = f; st.map = initMap('policy', f.header, P_FIELDS);
      if (!st.name) st.name = f.name.replace(/\.(csv|xlsx?|txt)$/i, '').replace(/_정책표$/, '');
      const per = st.map.period >= 0 && f.rows[0] ? f.rows[0][st.map.period] : '';
      const ds = String(per).match(/\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[./]\d{1,2}/g) || [];
      const yr = DB.today().slice(0, 4);
      const fix = s => toDate(/^\d{1,2}[./]\d{1,2}$/.test(s) ? `${yr}.${s}` : s);
      if (!st.from && ds[0]) st.from = fix(ds[0]);
      if (!st.to && ds[1]) st.to = fix(ds[1]);
      work();
    });
    work();
  }
  function policyRows(rows, map) {
    return rows.map(r => ({
      type: normType(pick(r, map, 'type')) || pick(r, map, 'type'), amount: num(pick(r, map, 'amount')),
      model: pick(r, map, 'model'), plan: pick(r, map, 'plan'), cond: pick(r, map, 'cond'), title: pick(r, map, 'title'),
      period: pick(r, map, 'period'), channel: pick(r, map, 'channel'), page: pick(r, map, 'page'), note: pick(r, map, 'note'),
    })).filter(x => x.amount != null && !isNaN(x.amount) && x.amount !== 0);
  }
  const policyTable = rows => `<div class="table-wrap"><table class="tbl mini"><thead><tr><th>쪽</th><th>정책명</th><th>가입유형</th><th>모델</th><th>요금제</th><th>지급액</th><th>조건</th></tr></thead><tbody>
    ${rows.map(x => `<tr><td>${esc(x.page)}</td><td>${esc(x.title)}</td><td>${esc(x.type)}</td><td>${esc(x.model)}</td><td>${esc(x.plan)}</td><td><b>${won(x.amount)}</b></td><td><small>${esc(x.cond)}</small></td></tr>`).join('')}</tbody></table></div>`;

  // ══ ② 개통 대조 ═════════════════════════════
  const S_FIELDS = [
    { k: 'date', label: '개통일', req: 1, w: ['개통일', '개통일자', '가입일', '일자', '날짜'] },
    { k: 'phone', label: '전화번호(뒤 4자리라도)', w: ['개통번호', '전화번호', '휴대폰번호', '서비스번호', '번호'] },
    { k: 'cust', label: '고객명', w: ['고객명', '가입자명', '명의자', '이름', '고객'] },
    { k: 'type', label: '가입유형', w: ['가입유형', '개통유형', '유형', '구분'] },
    { k: 'model', label: '모델', w: ['모델명', '단말기명', '모델', '단말', '기종'] },
    { k: 'store', label: '매장', w: ['매장', '판매점', '지점', '점포'] },
    { k: 'staff', label: '판매사', w: ['판매사', '담당', '판매자', '사원'] },
    { k: 'status', label: '상태(취소 여부)', w: ['상태', '개통상태', '취소'] },
  ];

  async function salesTab(el) {
    const st = salesTab.st ||= { file: null, map: null, show: 'diff' };
    const sales = await DB.list('sale');

    el.innerHTML = `
      <div class="card"><h3>전산 개통 자료와 판매 입력 대조 <small class="muted">올린 파일은 저장하지 않고 이 화면에서만 비교합니다</small></h3>
        <div id="s-drop"></div><div id="s-work"></div></div>`;

    const work = () => {
      const w = $('#s-work', el);
      if (!st.file) { w.innerHTML = `<p class="hint">전화번호 뒤 4자리 + 개통일로 짝을 찾고, 번호가 없으면 고객명 + 개통일로 찾습니다. 파일에 있는 날짜 범위 안의 판매 입력만 비교합니다.</p>`; return; }
      const { header, rows } = st.file, map = st.map;
      const ok = map.date >= 0 && (map.phone >= 0 || map.cust >= 0);
      w.innerHTML = `
        <p class="imp-file">${icon('file', 16)} <b>${esc(st.file.name)}</b> · ${rows.length}줄 <button class="btn sm" id="s-clear">다른 파일</button></p>
        <h4>칸 맞추기 <small class="muted">개통일과, 전화번호 또는 고객명은 꼭 골라 주세요</small></h4>
        ${mapForm(S_FIELDS, header, map)}<div id="s-res"></div>`;
      $('#s-clear', w).onclick = () => { st.file = null; work(); };
      bindMap(w, map, () => { rememberMap('sales', header, map); work(); });
      if (!ok) { $('#s-res', w).innerHTML = '<p class="warn">개통일, 그리고 전화번호나 고객명 칸을 골라야 대조합니다.</p>'; return; }
      drawResult($('#s-res', w), compareSales(rows, map, sales));
    };

    const drawResult = (host, R) => {
      const TABS = [['diff', '값 다름', R.diff], ['missing', '판매 입력에 없음', R.missing], ['extra', '전산에 없음', R.extra], ['match', '일치', R.match], ['skip', '날짜 못 읽음', R.skip]];
      host.innerHTML = `
        <p class="hint">비교 기간 <b>${esc(R.from)} ~ ${esc(R.to)}</b> · 전산 ${R.total}건 / 판매 입력 ${R.ours}건</p>
        <div class="kpis">${TABS.map(([k, l, a]) => `<button class="kpi imp-k ${st.show === k ? 'on' : ''} ${k === 'match' ? '' : a.length ? 'warnk' : ''}" data-show="${k}"><small>${l}</small><b>${a.length}건</b></button>`).join('')}</div>
        <div class="view-head"><p class="hint">${({ diff: '짝은 찾았는데 가입유형·상태가 다른 건', missing: '전산엔 개통됐는데 판매 입력에 안 올라온 건 — 판매사에게 입력 요청', extra: '판매 입력엔 있는데 전산 파일에 없는 건 — 개통일·번호 오타 또는 미개통 확인', match: '짝이 맞고 값도 같은 건', skip: '개통일을 날짜로 읽지 못한 줄' })[st.show]}</p>
          <button class="btn sm" id="s-csv">${icon('upload', 14)} 결과 엑셀로 저장</button></div>
        <div class="table-wrap wide-tbl"><table class="tbl"><thead><tr><th>결과</th><th>개통일</th><th>고객</th><th>번호 뒤</th><th>전산 유형</th><th>입력 유형</th><th>전산 모델</th><th>입력 모델</th><th>매장</th><th>판매사(입력)</th><th>다른 점</th></tr></thead>
        <tbody>${rowsOf(R, st.show).map(x => `<tr ${x.sale ? `data-sid="${x.sale.id}" class="click"` : ''}>
          <td data-l="결과">${badge(x.res)}</td><td data-l="개통일">${esc(x.date)}</td><td data-l="고객">${esc(x.cust)}</td><td data-l="번호 뒤">${esc(x.l4)}</td>
          <td data-l="전산 유형">${esc(x.etype)}</td><td data-l="입력 유형">${esc(x.otype)}</td><td data-l="전산 모델"><small>${esc(x.emodel)}</small></td><td data-l="입력 모델"><small>${esc(x.omodel)}</small></td>
          <td data-l="매장">${esc(x.store)}</td><td data-l="판매사">${esc(x.staff)}</td><td data-l="다른 점">${esc(x.why)}</td></tr>`).join('') || `<tr><td colspan="11" class="empty">해당 건이 없습니다</td></tr>`}</tbody></table></div>
        <p class="muted">모델은 전산(모델 코드)과 판매 입력(이름) 표기가 달라 참고로만 보여 줍니다.</p>`;
      $$('[data-show]', host).forEach(b => b.onclick = () => { st.show = b.dataset.show; drawResult(host, R); });
      $$('tr[data-sid]', host).forEach(tr => tr.onclick = () => VIEWS._openDetail(DB.modOf('crm'), tr.dataset.sid));
      $('#s-csv', host).onclick = () => {
        const all = ['diff', 'missing', 'extra', 'match', 'skip'].flatMap(k => rowsOf(R, k));
        downloadCsv(`개통대조_${DB.today()}.csv`, [['결과', '개통일', '고객', '번호 뒤', '전산 유형', '입력 유형', '전산 모델', '입력 모델', '매장', '판매사(입력)', '다른 점'],
          ...all.map(x => [x.res, x.date, x.cust, x.l4, x.etype, x.otype, x.emodel, x.omodel, x.store, x.staff, x.why])]);
        DB.log('개통 대조 결과 저장', 'sale', null, { file: st.file.name, count: all.length });
      };
    };

    dropBox($('#s-drop', el), '전산에서 내려받은 개통 목록(엑셀·CSV)', f => {
      st.file = f; st.map = initMap('sales', f.header, S_FIELDS); st.show = 'diff';
      DB.log('개통 자료 대조', 'sale', null, { file: f.name, rows: f.rows.length });
      work();
    });
    work();
  }

  function compareSales(rows, map, sales) {
    const E = [], skip = [];
    rows.forEach(r => {
      const date = toDate(pick(r, map, 'date'));
      const e = { date, l4: last4(pick(r, map, 'phone')), cust: pick(r, map, 'cust'), type: normType(pick(r, map, 'type')),
        model: pick(r, map, 'model'), store: pick(r, map, 'store'), staff: pick(r, map, 'staff'), status: pick(r, map, 'status') };
      if (!date) { if (Object.values(e).some(Boolean)) skip.push(e); return; }
      e.cancel = /취소|해지|철회/.test(e.status);
      E.push(e);
    });
    const dates = E.map(e => e.date).sort();
    const from = dates[0] || '', to = dates[dates.length - 1] || '';
    const ours = sales.filter(s => s.ref_date && s.ref_date >= from && s.ref_date <= to);
    const used = new Set();
    const match = [], diff = [], missing = [];
    // 1차: 번호 뒤 4자리 + 날짜, 2차: 이름 + 날짜, 3차: 번호 뒤 4자리 + 날짜 ±1일(전산 개통일이 하루 밀리는 경우)
    const near = (a, b) => Math.abs(new Date(a) - new Date(b)) <= 864e5;
    const find = e => {
      const free = ours.filter(s => !used.has(s.id));
      return (e.l4 && free.find(s => s.ref_date === e.date && last4(s.data.phone) === e.l4))
        || (e.cust && free.find(s => s.ref_date === e.date && sameName(s.data.cust, e.cust)))
        || (e.l4 && free.find(s => near(s.ref_date, e.date) && last4(s.data.phone) === e.l4 && (!e.cust || sameName(s.data.cust, e.cust))));
    };
    E.forEach(e => {
      const s = find(e);
      if (!s) { if (!e.cancel) missing.push({ e }); return; }
      used.add(s.id);
      const why = [];
      if (s.ref_date !== e.date) why.push(`개통일 ${md(e.date)}↔${md(s.ref_date)}`);
      if (e.type && s.data.type && e.type !== s.data.type) why.push(`유형 ${e.type}↔${s.data.type}`);
      if (e.cancel && s.status !== '개통취소') why.push('전산은 취소인데 입력은 개통');
      if (!e.cancel && s.status === '개통취소') why.push('입력은 개통취소인데 전산은 개통');
      if (e.store) { const fs = findStore(e.store); if (fs && fs.id !== s.store_id) why.push(`매장 ${fs.name}↔${storeName(s.store_id)}`); }
      (why.length ? diff : match).push({ e, s, why: why.join(', ') });
    });
    const extra = ours.filter(s => !used.has(s.id) && s.status !== '개통취소').map(s => ({ s }));
    return { from, to, total: E.length, ours: ours.length, match, diff, missing, extra, skip: skip.map(e => ({ e })) };
  }
  function rowsOf(R, k) {
    const RES = { match: '일치', diff: '값 다름', missing: '입력 없음', extra: '전산 없음', skip: '날짜 못 읽음' };
    return R[k].map(({ e = {}, s, why = '' }) => ({
      res: RES[k], sale: s, date: e.date || (s && s.ref_date) || '', cust: e.cust || (s && s.data.cust) || '',
      l4: e.l4 || (s && last4(s.data.phone)) || '', etype: e.type || '', otype: s ? s.data.type || '' : '',
      emodel: e.model || '', omodel: s ? s.data.model || '' : '',
      store: s ? storeName(s.store_id) : e.store || '', staff: s ? DB.memberName(s.owner) : e.staff ? `(전산) ${e.staff}` : '', why,
    }));
  }

  // ══ ③ 재고 갱신 ═════════════════════════════
  const K_FIELDS = [
    { k: 'serial', label: '일련번호', req: 1, w: ['일련번호', '시리얼', 'IMEI', '단말기번호', 'S/N'] },
    { k: 'model', label: '모델', w: ['모델명', '단말기명', '모델', '기종'] },
    { k: 'color', label: '색상', w: ['색상', '컬러', '색'] },
    { k: 'cap', label: '용량', w: ['용량', '메모리'] },
    { k: 'store', label: '매장(보유처)', w: ['보유처', '매장', '재고위치', '판매점', '지점'] },
    { k: 'date', label: '입고일', w: ['입고일', '입고일자', '입고'] },
    { k: 'status', label: '상태', w: ['재고상태', '상태'] },
  ];
  const normStockStatus = s => {
    const x = String(s || '');
    if (!x) return '보유';
    if (/판매|출고|개통/.test(x)) return '판매';
    if (/이동|배송/.test(x)) return '이동 중';
    if (/반품|회수/.test(x)) return '반품';
    return '보유';
  };
  const normSerial = s => String(s || '').replace(/[\s-]/g, '').toUpperCase();

  async function stockTab(el) {
    const st = stockTab.st ||= { file: null, map: null, show: 'new', markGone: false };
    const stock = await DB.list('stock');

    el.innerHTML = `
      <div class="card"><h3>전산 재고로 재고 현황 맞추기 <small class="muted">일련번호가 같으면 같은 단말로 봅니다</small></h3>
        <div id="k-drop"></div><div id="k-work"></div></div>`;

    const work = () => {
      const w = $('#k-work', el);
      if (!st.file) { w.innerHTML = '<p class="hint">미리 보기에서 새로 들어올 단말·바뀌는 단말을 먼저 확인하고, [반영]을 눌러야 재고 현황이 바뀝니다.</p>'; return; }
      const { header, rows } = st.file, map = st.map;
      w.innerHTML = `
        <p class="imp-file">${icon('file', 16)} <b>${esc(st.file.name)}</b> · ${rows.length}줄 <button class="btn sm" id="k-clear">다른 파일</button></p>
        <h4>칸 맞추기</h4>${mapForm(K_FIELDS, header, map)}<div id="k-res"></div>`;
      $('#k-clear', w).onclick = () => { st.file = null; work(); };
      bindMap(w, map, () => { rememberMap('stock', header, map); work(); });
      if (map.serial < 0) { $('#k-res', w).innerHTML = '<p class="warn">일련번호 칸을 골라야 비교합니다.</p>'; return; }
      drawPlan($('#k-res', w), planStock(rows, map, stock));
    };

    const drawPlan = (host, P) => {
      const TABS = [['new', '새로 추가', P.add], ['chg', '바뀜', P.chg], ['same', '그대로', P.same], ['gone', '전산에 없음', P.gone], ['bad', '확인 필요', P.bad]];
      const list = { new: P.add, chg: P.chg, same: P.same, gone: P.gone, bad: P.bad }[st.show];
      host.innerHTML = `
        <div class="kpis">${TABS.map(([k, l, a]) => `<button class="kpi imp-k ${st.show === k ? 'on' : ''} ${k === 'bad' && a.length ? 'warnk' : ''}" data-show="${k}"><small>${l}</small><b>${a.length}대</b></button>`).join('')}</div>
        <div class="table-wrap wide-tbl"><table class="tbl"><thead><tr><th>일련번호</th><th>모델</th><th>색상·용량</th><th>매장</th><th>상태</th><th>입고일</th><th>바뀌는 점</th></tr></thead><tbody>
        ${list.slice(0, 300).map(x => `<tr><td data-l="일련번호"><code>${esc(x.serial)}</code></td><td data-l="모델">${esc(x.model)}</td><td data-l="색상·용량">${esc([x.color, x.cap].filter(Boolean).join(' · '))}</td>
          <td data-l="매장">${esc(x.storeName)}</td><td data-l="상태">${badge(x.status)}</td><td data-l="입고일">${esc(x.date || '')}</td><td data-l="바뀌는 점"><small>${esc(x.why || '')}</small></td></tr>`).join('') || '<tr><td colspan="7" class="empty">해당 단말이 없습니다</td></tr>'}
        </tbody></table></div>${list.length > 300 ? `<p class="muted">… 외 ${list.length - 300}대</p>` : ''}
        <div class="imp-save">
          <label class="chk"><input type="checkbox" id="k-gone" ${st.markGone ? 'checked' : ''}> 전산에 없는 '보유' 단말 ${P.gone.length}대를 '판매'로 바꾸기 <small class="muted">(전체 매장 재고 파일일 때만)</small></label>
          <button class="btn primary" id="k-apply" ${P.add.length + P.chg.length + (st.markGone ? P.gone.length : 0) ? '' : 'disabled'}>반영: 추가 ${P.add.length} · 수정 ${P.chg.length + (st.markGone ? P.gone.length : 0)}</button>
        </div>`;
      $$('[data-show]', host).forEach(b => b.onclick = () => { st.show = b.dataset.show; drawPlan(host, P); });
      $('#k-gone', host).onchange = e => { st.markGone = e.target.checked; drawPlan(host, P); };
      $('#k-apply', host).onclick = async () => {
        const nChg = P.chg.length + (st.markGone ? P.gone.length : 0);
        if (!await confirmBox(`재고 현황에 ${P.add.length}대를 추가하고 ${nChg}대를 수정할까요?`, '반영')) return;
        const btn = $('#k-apply', host); btn.disabled = true; btn.textContent = '반영 중…';
        try {
          for (const x of P.add) await DB.save('stock', { status: x.status, store_id: x.store_id, ref_date: x.date || DB.today(),
            data: { model: x.model, color: x.color, cap: x.cap, serial: x.serial, src: st.file.name } }, { quiet: true, noFlush: true });
          for (const x of P.chg) await DB.save('stock', { ...x.rec, status: x.status, store_id: x.store_id, ref_date: x.date || x.rec.ref_date,
            data: { ...x.rec.data, model: x.model || x.rec.data.model, color: x.color || x.rec.data.color, cap: x.cap || x.rec.data.cap, src: st.file.name } }, { quiet: true, noFlush: true });
          if (st.markGone) for (const x of P.gone) await DB.save('stock', { ...x.rec, status: '판매', data: { ...x.rec.data, src: st.file.name } }, { quiet: true, noFlush: true });
          DB.flush();
          await DB.log('재고 일괄 반영', 'stock', null, { file: st.file.name, add: P.add.length, chg: nChg });
          toast(`재고 현황에 반영했습니다 (추가 ${P.add.length} · 수정 ${nChg})`, 'ok');
          st.file = null; UI.route();
        } catch (e) { toast('반영 중 오류: ' + e.message, 'bad'); btn.disabled = false; }
      };
    };

    dropBox($('#k-drop', el), '전산에서 내려받은 재고 목록(엑셀·CSV)', f => {
      st.file = f; st.map = initMap('stock', f.header, K_FIELDS); st.show = 'new'; st.markGone = false; work();
    });
    work();
  }

  function planStock(rows, map, stock) {
    const bySerial = new Map(stock.map(r => [normSerial(r.data.serial), r]));
    const seen = new Set(), add = [], chg = [], same = [], bad = [];
    rows.forEach(r => {
      const serial = normSerial(pick(r, map, 'serial'));
      const rawStore = pick(r, map, 'store');
      const fs = rawStore ? findStore(rawStore) : null;
      const x = { serial, model: pick(r, map, 'model'), color: pick(r, map, 'color'), cap: pick(r, map, 'cap'),
        date: toDate(pick(r, map, 'date')), status: normStockStatus(pick(r, map, 'status')) };
      if (!serial) return;
      if (seen.has(serial)) { bad.push({ ...x, storeName: rawStore, why: '파일 안에 같은 일련번호가 또 있음' }); return; }
      seen.add(serial);
      const cur = bySerial.get(serial);
      if (rawStore && !fs) { bad.push({ ...x, storeName: rawStore, why: `매장 이름 '${rawStore}'을 사내망 매장에서 못 찾음` }); return; }
      const store_id = fs ? fs.id : cur ? cur.store_id : null;
      if (!store_id) { bad.push({ ...x, storeName: '', why: '매장 칸이 없어 어느 매장 재고인지 모름' }); return; }
      x.store_id = store_id; x.storeName = storeName(store_id);
      if (!cur) { add.push(x); return; }
      const why = [];
      if (cur.store_id !== store_id) why.push(`매장 ${storeName(cur.store_id)}→${x.storeName}`);
      if (cur.status !== x.status) why.push(`상태 ${cur.status}→${x.status}`);
      if (x.model && cur.data.model !== x.model) why.push(`모델 ${cur.data.model || '—'}→${x.model}`);
      (why.length ? chg : same).push({ ...x, rec: cur, why: why.join(', ') });
    });
    const gone = stock.filter(r => r.status === '보유' && !seen.has(normSerial(r.data.serial)))
      .map(r => ({ serial: r.data.serial, model: r.data.model, color: r.data.color, cap: r.data.cap, storeName: storeName(r.store_id), status: r.status, date: r.ref_date, rec: r, why: '전산 파일에 없음 → 체크하면 판매로' }));
    return { add, chg, same, gone, bad };
  }

  // ══ 화면 ═══════════════════════════════════
  const TABS = [['policy', '정책표', policyTab], ['sales', '개통 대조', salesTab], ['stock', '재고 갱신', stockTab]];
  VIEWS.import = async (el, mod, sub) => {
    const cur = TABS.find(t => t[0] === sub) || TABS[0];
    el.innerHTML = `
      <div class="view-head"><p class="hint">클라우드PC에서 꺼낸 엑셀·CSV를 올려 사내망 자료와 맞춥니다. 고객 주민번호 같은 민감 정보 칸은 읽지도 저장하지도 않습니다.</p></div>
      <div class="imp-tabs">${TABS.map(([k, l]) => `<button class="${k === cur[0] ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div id="imp-body"><div class="loading">불러오는 중…</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => UI.go('import', b.dataset.tab));
    await cur[2]($('#imp-body', el));
  };
})();
