// 공통 목록·등록 화면 — config.js의 MODULES 설정대로 판매일보·약속·해피콜·대납·중고폰·재고·실사·업무요청·휴무를 그림
(() => {
  const C = window.CFG;
  const { esc, $, $$, won, md, dt, icon, badge, toast, drawer, closeDrawer, confirmBox } = UI;
  const FILE_T = ['file', 'sign'];

  // 기록 1건에 첨부가 있나
  const hasFile = (mod, r) => (mod.fields || []).some(f => FILE_T.includes(f.type) && r.data[f.k]);

  // 상태를 바꿀 수 있나: 승인형 메뉴는 점장·관리자, 나머지는 본인도
  const canChange = (mod, r) => DB.canApprove() || (!mod.approver && mod.id !== 'crm' && mod.id !== 'ob' && r.owner === DB.me.uid);

  // 승인함에 들어갈 건(첫 번째 상태 = 대기)
  VIEWS._pending = async () => {
    const mods = C.MODULES.filter(m => m.approver && m.kind);
    const all = await DB.listMany(mods.map(m => m.kind));
    return mods.flatMap(m => all[m.kind].filter(r => r.status === m.statuses[0]).map(r => ({ mod: m, r })))
      .sort((a, b) => a.r.created_at.localeCompare(b.r.created_at));
  };

  // 판매건 목록(연결용) — 한 번 불러 쓰고 화면 바뀌면 다시
  let saleCache = null;
  const sales = async (fresh) => { if (!saleCache || fresh) saleCache = await DB.list('sale'); return saleCache; };
  const saleLabel = s => s ? `${md(s.ref_date)} ${s.data.cust || ''} · ${s.data.model || ''}` : '';

  // ── 칸 하나 그리기(등록 화면) ─────────────────
  // ── 카테고리 선택칸 데이터 ─────────────────────
  // 모델: 삼성폰·아이폰·태블릿·워치·노트북으로 묶음(모델 관리와 같은 묶음)
  const modelGroups = () => {
    const by = {};
    DB.modelCatalog().forEach(m => { const g = DB.modelGroupOf(m); (by[g] ||= []).push({ v: `${m.n} · ${m.c}`, t: m.n, sub: m.c }); });
    return DB.MODEL_GROUPS.filter(g => by[g.key]).map(g => ({ label: g.label, items: by[g.key].sort((a, b) => a.t.localeCompare(b.t, 'ko', { numeric: true })) }));
  };
  // 요금제: 전략 요금제(포인트) → 5G 일반 → 프리미엄 팩 → 키즈·청소년 → 유쓰 → 시니어 → 복지 → 그동안 입력한 요금제
  const wonM = n => n ? `월 ${Number(n).toLocaleString('ko-KR')}원` : '';
  const planGroups = list => {
    const out = [{ label: '전략 요금제 (포인트)', items: C.PT_PLANS.map(x => ({ v: x.n, t: x.n, pt: x.p })) }];
    const seg = { '5G 일반': [], '5G 프리미엄 팩': [], '5G 키즈·청소년': [], '5G 유쓰(청년)': [], '5G 시니어': [], '5G 복지': [], 'LTE 요금제': [], '2nd 디바이스(워치·태블릿)': [] };
    const seen = new Set(out[0].items.map(i => i.v));
    (window.LG_PLANS || []).forEach(g => (g.items || []).forEach(p => {
      if (seen.has(p.n)) return; seen.add(p.n);
      const key = /2nd/.test(g.g) ? '2nd 디바이스(워치·태블릿)' : /LTE/.test(g.g) ? 'LTE 요금제' : /복지/.test(g.g + p.n) ? '5G 복지' : /프리미엄/.test(g.g) ? '5G 프리미엄 팩' : /키즈|청소년/.test(p.n) ? '5G 키즈·청소년'
        : /유쓰/.test(p.n) ? '5G 유쓰(청년)' : /시니어/.test(p.n) ? '5G 시니어' : '5G 일반';
      seg[key].push({ v: p.n, t: p.n, sub: wonM(p.f), f: p.f || 0 });
    }));
    Object.entries(seg).forEach(([label, items]) => items.length && out.push({ label, items: items.sort((a, b) => a.f - b.f || a.t.localeCompare(b.t, 'ko', { numeric: true })) }));
    const past = [...new Set(list.flatMap(s => [s.data.plan, s.data.plan3, s.data.plan6]).filter(Boolean))].filter(n => !seen.has(n)).sort();
    if (past.length) out.push({ label: '그동안 입력한 요금제', items: past.map(n => ({ v: n, t: n })) });
    return out;
  };
  const pickHtml = (f, val, req, ph) => `<div class="pick" data-pick="${f.type}"><input type="text" name="${f.k}" value="${esc(val)}" autocomplete="off" placeholder="${ph}"${req}><button type="button" class="pk-tog" data-pktog aria-label="목록 열기">▾</button><div class="pk-pop" hidden><div class="pk-tabs"></div><div class="pk-list"></div></div></div>`;
  // 선택칸 동작: 탭하면 카테고리 버튼 + 묶음별 목록, 글자를 치면 전체에서 검색, 목록에 없으면 친 그대로 저장
  function bindPick(w, groups) {
    const inp = $('input', w), pop = $('.pk-pop', w), tabs = $('.pk-tabs', w), lst = $('.pk-list', w);
    let cat = -1;
    const draw = () => {
      const q = inp.dataset.typed === '1' ? inp.value.trim().toLowerCase() : '';
      tabs.innerHTML = `<button type="button" data-cat="-1" class="${cat < 0 ? 'on' : ''}">전체</button>` +
        groups.map((g, i) => `<button type="button" data-cat="${i}" class="${cat === i ? 'on' : ''}">${esc(g.label)} <em>${g.items.length}</em></button>`).join('');
      let html = '', n = 0;
      groups.forEach((g, i) => {
        if (!q && cat >= 0 && cat !== i) return;
        const its = g.items.filter(it => !q || it.t.toLowerCase().includes(q) || (it.sub || '').toLowerCase().includes(q));
        if (!its.length) return;
        n += its.length;
        html += `<div class="pk-gh">${esc(g.label)}</div>` + its.map(it => `<button type="button" class="pk-it${it.v === inp.value ? ' on' : ''}" data-v="${esc(it.v)}"><b>${esc(it.t)}</b>${it.pt != null ? `<em class="mpt">+${it.pt}p</em>` : ''}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`).join('');
      });
      lst.innerHTML = n ? html : `<div class="pk-none">목록에 없음 · 입력한 그대로 저장됩니다</div>`;
      tabs.hidden = !!q;
    };
    const open = () => { pop.hidden = false; draw(); };
    inp.addEventListener('focus', () => { inp.dataset.typed = ''; open(); });
    inp.addEventListener('input', () => { inp.dataset.typed = '1'; open(); lst.scrollTop = 0; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); pop.hidden = true; } });
    $('[data-pktog]', w).onclick = () => { if (pop.hidden) { inp.dataset.typed = ''; open(); } else pop.hidden = true; };
    tabs.addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = +b.dataset.cat; draw(); lst.scrollTop = 0; });
    lst.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      inp.value = b.dataset.v; inp.dataset.typed = ''; pop.hidden = true;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    });
    document.addEventListener('mousedown', e => { if (!w.contains(e.target)) pop.hidden = true; });
  }
  const PROMISE_QUICK = ['부가서비스 삭제', '요금제 변경', '사은품 지급', '대납 지급'];
  const promiseRow = (p = {}) => `<div class="prow"><input type="date" value="${esc(p.date || '')}"><input type="text" value="${esc(p.what || '')}" placeholder="약속 내용 (예: 부가서비스 삭제)"><button type="button" class="icon-btn" data-prm-del aria-label="이 약속 지우기">${icon('x', 16)}</button></div>`;

  function fieldHtml(f, v, saleList) {
    const req = f.req ? ' required' : '';
    const lab = `<span>${esc(f.label)}${f.req ? ' <i class="req">*</i>' : ''}</span>`;
    const val = v == null ? '' : v;
    let inp;
    switch (f.type) {
      case 'textarea': inp = `<textarea name="${f.k}" rows="3"${req}>${esc(val)}</textarea>`; break;
      case 'select': inp = `<select name="${f.k}"${req}><option value="">선택</option>${f.opts.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; break;
      case 'date': inp = `<input type="date" name="${f.k}" value="${esc(val)}"${req}>`; break;
      case 'num': inp = `<input type="number" inputmode="numeric" name="${f.k}" value="${esc(val)}"${req}>`; break;
      case 'money': inp = `<div class="money"><input type="text" inputmode="numeric" name="${f.k}" value="${val === '' ? '' : Number(val).toLocaleString('ko-KR')}" data-money${req}><em>원</em></div>`; break;
      case 'phone': inp = `<input type="tel" name="${f.k}" value="${esc(val)}" placeholder="010-0000-0000"${req}>`; break;
      case 'check': return `<label class="fld check"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`;
      case 'sale': inp = `<select name="${f.k}"${req}><option value="">연결 안 함</option>${saleList.map(s => `<option value="${s.id}" ${s.id === val ? 'selected' : ''}>${esc(saleLabel(s))}</option>`).join('')}</select>`; break;
      case 'file': inp = `<input type="file" name="${f.k}" ${f.accept ? `accept="${f.accept}"` : ''}${f.req && !val ? ' required' : ''}>${val ? `<small class="had">올린 파일: ${esc(val.name)} (새로 고르면 바뀜)</small>` : ''}`; break;
      case 'sign': inp = `<div class="sign"><canvas width="600" height="180"></canvas><input type="hidden" name="${f.k}" value="${esc(val)}"><button type="button" class="btn sm" data-sign-clear>다시 쓰기</button>${val ? '<small class="had">이미 서명됨 · 새로 쓰면 바뀜</small>' : ''}</div>`; break;
      case 'section': return `<h4 class="fld wide sec">${esc(f.label)}</h4>`;
      case 'multi': {
        const cur = Array.isArray(val) ? val : [], opts = [...new Set([...(f.opts || []), ...cur])];
        const ptv = o => f.pts && f.pts[o] != null ? f.pts[o] : '';
        const pt = o => ptv(o) !== '' ? `<em class="mpt">+${ptv(o)}p</em>` : '';
        return `<div class="fld wide"><span>${esc(f.label)}</span><div class="multi msch" data-multi="${f.k}">
          <div class="msel" data-msel></div>
          <div class="msch-in"><input type="text" class="msearch" placeholder="검색해서 선택 · 탭하면 목록이 열려요"><button type="button" class="btn sm" data-madd hidden>직접 추가</button></div>
          <div class="mlist" data-mlist hidden>
            ${opts.map(o => `<label class="mrow"><input type="checkbox" value="${esc(o)}" ${cur.includes(o) ? 'checked' : ''} data-pt="${ptv(o)}"><b>${esc(o)}</b>${pt(o)}</label>`).join('')}
            <div class="mnone" data-mnone hidden>목록에 없음 · ‘직접 추가’를 누르세요</div>
          </div></div></div>`;
      }
      case 'plan': inp = `${pickHtml(f, val, req, '탭해서 종류별로 고르기 · 검색도 됩니다')}${f.after ? `<small class="due" data-after="${f.after}"></small>` : ''}`; break;
      case 'model': inp = pickHtml(f, val, req, '탭해서 삼성·아이폰별로 고르기 · 검색도 됩니다'); break;
      case 'promises': {
        const cur = Array.isArray(val) ? val : [];
        return `<div class="fld wide"><span>${esc(f.label)}</span><div class="prms" data-prms="${f.k}">${cur.map(promiseRow).join('')}</div>
          <div class="pquick">${PROMISE_QUICK.map(q => `<button type="button" class="btn sm" data-pq="${esc(q)}">${icon('plus', 12)} ${esc(q)}</button>`).join('')}<button type="button" class="btn sm" data-pq="">${icon('plus', 12)} 직접 입력</button></div>
          <small class="muted">날짜가 되면 담당자 알림과 오늘의 할 일 달력에 올라갑니다</small></div>`;
      }
      case 'note': return `<div class="fld wide note-box">${icon('chat', 16)} <b>${esc(f.label)}</b> — ${esc(f.text)}</div>`;
      default: inp = `<input type="text" name="${f.k}" value="${esc(val)}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}${req}>`;
    }
    return `<label class="fld ${f.wide || f.type === 'textarea' ? 'wide' : ''}">${lab}${inp}</label>`;
  }

  function bindSign(box) {
    $$('.sign', box).forEach(w => {
      const cv = $('canvas', w), hid = $('input', w), ctx = cv.getContext('2d');
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#111';
      if (hid.value && hid.value.startsWith('data:')) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0); im.src = hid.value; }
      let on = false, dirty = false;
      const pos = e => { const b = cv.getBoundingClientRect(), p = e.touches ? e.touches[0] : e; return [(p.clientX - b.left) * cv.width / b.width, (p.clientY - b.top) * cv.height / b.height]; };
      const down = e => { e.preventDefault(); on = true; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
      const move = e => { if (!on) return; e.preventDefault(); const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); dirty = true; };
      const up = () => { if (on && dirty) hid.value = cv.toDataURL('image/png'); on = false; };
      cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      cv.addEventListener('touchstart', down, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up);
      $('[data-sign-clear]', w).onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); hid.value = ''; };
    });
  }

  // ── 등록·수정 화면 ───────────────────────────
  async function openForm(mod, rec, preset = {}, after) {
    const r = rec || { status: mod.statuses ? mod.statuses[0] : '', ref_date: DB.today(), data: { ...preset } };
    const saleList = (mod.fields || []).some(f => f.type === 'sale') ? await sales(true) : [];
    const val = f => f.k === 'ref_date' ? r.ref_date : r.data[f.k];
    // 온라인 실적 칸: 실적관리와 연결된 직원(온라인팀)이 쓰거나, 이미 판매경로가 들어간 건을 고칠 때만 보임
    const flds = (mod.fields || []).filter(f => !f.online || !!DB.me.erp_pid || !!r.data.channel);
    const sync = mod.id === 'crm' && r.data.erp_sync ? `<p class="hint">${icon('list', 14)} 실적관리 연동: ${esc(r.data.erp_sync)}</p>` : '';
    const pickData = {
      model: (mod.fields || []).some(f => f.type === 'model') ? modelGroups() : [],
      plan: (mod.fields || []).some(f => f.type === 'plan') ? planGroups(await sales()) : [],
    };
    const box = drawer((rec ? '수정 · ' : '새로 등록 · ') + mod.title, `
      <form class="form" id="rec-form">
        ${mod.desc ? `<p class="hint">${esc(mod.desc)}</p>` : ''}${sync}
        <div class="grid">${flds.map(f => fieldHtml(f, val(f), saleList)).join('')}</div>
        ${rec && canChange(mod, rec) ? `<label class="fld"><span>상태</span><select name="_status">${mod.statuses.map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}
        ${mod.id === 'crm' ? `<div class="pt-bar" id="pt-bar"></div>` : ''}
        <div class="row-btns sticky"><button type="button" class="btn" data-close2>취소</button><button class="btn primary">${rec ? '저장' : '등록'}</button></div>
      </form>`, { wide: true });
    bindSign(box);
    $$('.pick', box).forEach(w => bindPick(w, pickData[w.dataset.pick] || []));
    $$('[data-money]', box).forEach(i => i.addEventListener('input', () => { const n = i.value.replace(/[^\d-]/g, ''); i.value = n ? Number(n).toLocaleString('ko-KR') : ''; }));
    $('[data-close2]', box).onclick = closeDrawer;
    // 적립 포인트 실시간 합계(판매 입력 화면)
    const ptBar = $('#pt-bar', box);
    const recalcPts = () => {
      if (!ptBar) return;
      let p = 0;
      $$('.multi input[type=checkbox]:checked', box).forEach(c => { p += (C.POINTS && C.POINTS[c.value]) || 0; });
      p = Math.round(p * 10) / 10;
      ptBar.innerHTML = `${icon('medal', 16)} 이 판매건 적립 포인트 <b>${p}</b> 포인트`;
    };
    // 검색형 다중선택: 고른 것만 칩으로, 나머지는 검색해서 펼침
    $$('.multi.msch', box).forEach(mw => {
      const sel = $('[data-msel]', mw), list = $('[data-mlist]', mw), search = $('.msearch', mw), addBtn = $('[data-madd]', mw), none = $('[data-mnone]', mw);
      const rows = () => $$('.mrow', list);
      const renderSel = () => {
        const chosen = rows().map(r => $('input', r)).filter(c => c.checked);
        sel.innerHTML = chosen.length
          ? chosen.map(c => { const p = c.dataset.pt; return `<span class="mtag">${esc(c.value)}${p !== '' && p != null ? `<em>+${p}p</em>` : ''}<button type="button" data-untag="${esc(c.value)}">×</button></span>`; }).join('')
          : '<span class="msel-none">아직 선택 안 함 · 아래에서 검색해 고르세요</span>';
        $$('[data-untag]', sel).forEach(b => b.onclick = () => {
          const c = rows().map(r => $('input', r)).find(x => x.value === b.dataset.untag);
          if (c) { c.checked = false; renderSel(); recalcPts(); }
        });
      };
      const filter = () => {
        const q = search.value.trim().toLowerCase();
        let shown = 0, exact = false;
        rows().forEach(r => {
          const t = $('b', r).textContent.toLowerCase(), hit = !q || t.includes(q);
          r.hidden = !hit; if (hit) shown++;
          if (t === q) exact = true;
        });
        none.hidden = !(q && shown === 0);
        addBtn.hidden = !(q && !exact);
      };
      search.addEventListener('focus', () => { list.hidden = false; filter(); });
      search.addEventListener('input', () => { list.hidden = false; filter(); });
      search.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!addBtn.hidden) addBtn.click(); } });
      list.addEventListener('change', e => { if (e.target.matches('input[type=checkbox]')) { renderSel(); recalcPts(); } });
      addBtn.onclick = () => {
        const v = search.value.trim(); if (!v) return;
        const c = rows().map(r => $('input', r)).find(x => x.value === v);
        if (c) c.checked = true;
        else none.insertAdjacentHTML('beforebegin', `<label class="mrow"><input type="checkbox" value="${esc(v)}" checked data-pt=""><b>${esc(v)}</b></label>`);
        search.value = ''; filter(); renderSel(); recalcPts();
      };
      box.addEventListener('mousedown', e => { if (!mw.contains(e.target)) list.hidden = true; });
      renderSel();
    });
    if (ptBar) recalcPts();
    // 기타 약속 줄 추가·삭제
    const bindPrm = () => $$('[data-prm-del]', box).forEach(b => b.onclick = () => b.parentElement.remove());
    $$('[data-pq]', box).forEach(b => b.onclick = () => {
      const w = $('.prms', box); w.insertAdjacentHTML('beforeend', promiseRow({ what: b.dataset.pq }));
      const row = w.lastElementChild; (b.dataset.pq ? row.querySelector('input[type=date]') : row.querySelector('input[type=text]')).focus(); bindPrm();
    });
    bindPrm();
    // 3개월·6개월 날짜 미리 보여주기
    const odate = $('input[name="ref_date"]', box);
    const showDue = () => $$('[data-after]', box).forEach(x => { x.textContent = odate && odate.value ? `→ ${DB.addDays(odate.value, +x.dataset.after)} 알림 (개통 ${x.dataset.after}일째)` : ''; });
    if (odate) odate.addEventListener('change', showDue); showDue();
    // 판매건을 고르면 고객명 자동 채움
    const sSel = $('select[name="sale"]', box), cust = $('input[name="cust"]', box);
    if (sSel && cust) sSel.onchange = () => { const s = saleList.find(x => x.id === sSel.value); if (s && !cust.value) cust.value = s.data.cust || ''; };

    $('#rec-form', box).onsubmit = async e => {
      e.preventDefault();
      const fm = e.target, btn = fm.querySelector('button.primary'); btn.disabled = true; btn.textContent = '저장 중…';
      try {
        const data = { ...r.data };
        if (mod.id === 'ob' && !data.rec && !data.cap && !(fm.elements.rec && fm.elements.rec.files[0]) && !(fm.elements.cap && fm.elements.cap.files[0]))
          throw new Error('상담 녹취 파일이나 익시오 통화 내역 캡처 중 하나는 꼭 올려 주세요');
        for (const f of mod.fields) {
          const el = fm.elements[f.k]; if (!el) continue;
          if (f.type === 'multi' || f.type === 'promises' || f.type === 'section') continue;
          if (f.type === 'file') {
            if (el.files[0]) {
              // 익시오 캡처는 올리기 전에 기기 안에서 글자를 읽어 둠(번호·날짜·통화시간 대조용)
              if (mod.id === 'ob' && f.k === 'cap' && VIEWS._obOcr) { btn.textContent = '캡처 글자 읽는 중…'; data.cap_ocr = await VIEWS._obOcr(el.files[0]); btn.textContent = '저장 중…'; }
              let file = el.files[0];
              // 녹취: 아이폰 에이닷 녹음처럼 형식 표시가 없는 파일은 m4a 녹음으로 보고 올림(재생되게)
              if (f.k === 'rec' && !file.type) file = new File([file], /\.[a-z0-9]{2,5}$/i.test(file.name) ? file.name : file.name + '.m4a', { type: 'audio/mp4' });
              data[f.k] = await DB.upload(file);
            }
          }
          else if (f.type === 'check') data[f.k] = el.checked;
          else if (f.type === 'money' || f.type === 'num') { const n = el.value.replace(/[^\d.-]/g, ''); data[f.k] = n === '' ? '' : Number(n); }
          else if (f.k !== 'ref_date') data[f.k] = el.value.trim();
        }
        for (const f of mod.fields) {
          if (f.type === 'multi') data[f.k] = $$(`[data-multi="${f.k}"] input[type=checkbox]:checked`, fm).map(c => c.value);
          if (f.type === 'promises') {
            const rows = $$(`[data-prms="${f.k}"] .prow`, fm).map(x => ({ date: x.children[0].value, what: x.children[1].value.trim() })).filter(p => p.what || p.date);
            if (rows.some(p => !p.date || !p.what)) throw new Error('기타 약속은 날짜와 내용을 둘 다 적어 주세요');
            // 약속을 고쳐도 그대로인 약속은 완료 표시 유지
            const old = r.data[f.k] || [], od = r.data.done || {}, nd = {};
            Object.keys(od).forEach(k => { if (!k.startsWith('e')) nd[k] = od[k]; });
            rows.forEach((p, i) => { const j = old.findIndex(o => o.date === p.date && o.what === p.what); if (j >= 0 && od['e' + j]) nd['e' + i] = od['e' + j]; });
            data[f.k] = rows; data.done = nd;
          }
        }
        // 대납 = 유통망지원금 + 기타대납 (기존 집계가 쓰는 daenap 합계를 같이 저장)
        if (mod.id === 'crm') data.daenap = (Number(data.daenap_official) || 0) + (Number(data.daenap_etc) || 0);
        // 온라인 실적(모요·핫딜)은 저장하면 서버가 실적관리 판매건으로 자동 등록 → 실적관리가 받는 값인지 미리 확인
        if (mod.id === 'crm' && (data.channel === '모요' || data.channel === '핫딜')) {
          if (!['번호이동', '기기변경'].includes(data.type)) throw new Error('실적관리에는 번호이동·기기변경만 올라갑니다. 가입유형을 확인하거나 판매경로를 매장 판매로 바꿔 주세요');
          if (!data.region) throw new Error('온라인 실적은 개통 지역을 골라 주세요');
          if (data.type !== '번호이동') data.id_open = false;
          // 요금제 월정액(실적관리 요금제 구간을 맞출 때 씀)
          const lp = (window.LG_PLANS || []).flatMap(g => g.items || []).find(p => p.n === data.plan);
          data.plan_fee = lp ? lp.f || 0 : 0;
        }
        // 판매건을 연결하면 고객명을 같이 저장(목록·요약 표시용)
        if (data.sale && !data.cust) { const s = saleList.find(x => x.id === data.sale); if (s) data.cust = s.data.cust || ''; }
        const next = { ...r, data, ref_date: fm.elements.ref_date ? fm.elements.ref_date.value : r.ref_date };
        if (fm.elements._status) next.status = fm.elements._status.value;
        // 실사: 서명이 들어가면 확인 완료로
        if (mod.id === 'stockcheck' && data.sign && next.status === '서명 대기' && DB.canApprove()) next.status = '확인 완료';
        const saved = await DB.save(mod.kind, next);
        const extra = (mod.links || []).includes('used') ? await syncUsed(saved) : '';
        closeDrawer(); toast((rec ? '저장했습니다' : '등록했습니다') + extra, 'ok');
        if (after) after(saved); else UI.route();
        UI.refreshCounts();
      } catch (err) { btn.disabled = false; btn.textContent = '다시 시도'; toast('저장하지 못했습니다: ' + err.message, 'bad'); }
    };
  }

  // 판매건에 반납 기종이 있으면 중고폰 관리에 '미수거'로 올림. 아직 미수거면 기종·상태·개통일을 따라 고침
  async function syncUsed(s) {
    const d = s.data || {};
    const ex = (await DB.list('used')).find(u => u.data.sale === s.id);
    if (!d.used_model) return ex ? ' · 중고폰 관리 건은 그대로 두었습니다' : '';
    const data = { sale: s.id, cust: d.cust || '', model: d.used_model, cond: d.used_cond || '' };
    if (!ex) {
      await DB.save('used', { status: '미수거', store_id: s.store_id, ref_date: s.ref_date, data: { ...data, cat: '보상기변 반납', checks: [] } });
      return ' · 중고폰 관리로 넘겼습니다';
    }
    if (ex.status === '미수거' && (ex.data.model !== data.model || (ex.data.cond || '') !== data.cond || ex.ref_date !== s.ref_date || ex.data.cust !== data.cust)) {
      await DB.save('used', { ...ex, ref_date: s.ref_date, data: { ...ex.data, ...data } });
      return ' · 중고폰 관리 건도 고쳤습니다';
    }
    return '';
  }

  // ── 값 보여주기 ──────────────────────────────
  async function showVal(f, v, r) {
    if (f.type === 'multi') return Array.isArray(v) && v.length ? v.map(x => `<span class="chip">${esc(x)}</span>`).join('') : '<span class="muted">없음</span>';
    if (f.type === 'promises') {
      const ts = r ? DB.todosOf(r).filter(t => t.key.startsWith('e')) : [];
      return Array.isArray(v) && v.length ? v.map((p, i) => { const t = ts.find(x => x.key === 'e' + i);
        return `<div class="tline">${t && t.done ? '<span class="badge green">완료</span>' : (p.date < DB.today() ? '<span class="badge red">지남</span>' : '<span class="badge amber">예정</span>')} ${esc(p.date)} · ${esc(p.what)}</div>`; }).join('') : '<span class="muted">없음</span>';
    }
    if (v == null || v === '') return '<span class="muted">—</span>';
    if (f.type === 'plan' && f.after && r) {
      const t = DB.todosOf(r).find(x => x.key === f.k);
      return `${esc(v)} <small class="muted">· ${t ? esc(t.date) : ''}</small> ${t && t.done ? '<span class="badge green">완료</span>' : ''}`;
    }
    switch (f.type) {
      case 'money': return won(v);
      case 'check': return v ? '예' : '아니오';
      case 'date': return esc(v);
      case 'sale': { const s = (await sales()).find(x => x.id === v); return s ? `<a href="#/crm/${s.id}">${esc(saleLabel(s))}</a>` : '<span class="muted">볼 수 없는 판매건</span>'; }
      case 'sign': return `<img class="sign-img" src="${v}" alt="서명">`;
      case 'file': {
        const u = await DB.fileUrl(v);
        if (v.type && v.type.startsWith('image/') && u) return `<a href="${u}" target="_blank"><img class="thumb" src="${u}" alt=""></a>`;
        if (v.type && v.type.startsWith('audio/') && u) return `<audio controls src="${u}"></audio>`;
        return u ? `<a href="${u}" target="_blank">${icon('clip', 14)} ${esc(v.name)}</a>` : `${icon('clip', 14)} ${esc(v.name)} <small class="muted">(시험 모드: 파일은 보관 안 함)</small>`;
      }
      case 'textarea': return `<div class="pre">${esc(v)}</div>`;
      default: return esc(v);
    }
  }

  // ── 상세 화면 ───────────────────────────────
  async function openDetail(mod, id) {
    const r = await DB.get(id);
    if (!r) { toast('볼 수 없거나 지워진 기록입니다', 'bad'); return; }
    DB.log('열람', mod.kind, id);
    const mine = r.owner === DB.me.uid;
    const canEdit = mine || DB.canApprove();
    const rows = [];
    for (const f of mod.fields) {
      if (f.type === 'note') continue;
      if (f.type === 'section') { rows.push(`<h4 class="kv-sec">${esc(f.label)}</h4>`); continue; }
      rows.push(`<div class="kv ${f.wide || FILE_T.includes(f.type) || f.type === 'textarea' ? 'wide' : ''}"><dt>${esc(f.label)}</dt><dd>${await showVal(f, f.k === 'ref_date' ? r.ref_date : r.data[f.k], r)}</dd></div>`);
    }

    // 판매일보면 후속 업무를 같이 보여줌
    let follow = '';
    if (mod.links) {
      const all = await DB.listMany(mod.links.map(k => DB.modOf(k).kind));
      follow = `<section class="follow"><h4>이 판매건의 후속 업무</h4>${mod.links.map(k => {
        const m = DB.modOf(k), rs = all[m.kind].filter(x => x.data.sale === r.id);
        return `<div class="follow-row"><b>${icon(m.icon, 16)} ${esc(m.title)}</b>
          <div>${rs.length ? rs.map(x => `<a href="#" data-open="${m.id}:${x.id}">${badge(x.status)} ${esc(DB.summary(x)).slice(0, 30)}</a>`).join('') : '<span class="muted">없음</span>'}</div>
          ${DB.canWrite(m) ? `<button class="btn sm" data-add="${m.id}">${icon('plus', 14)} 등록</button>` : ''}</div>`;
      }).join('')}</section>`;
    }

    const statusBtns = canChange(mod, r) ? `<div class="status-btns">${mod.statuses.filter(s => s !== r.status).map(s => `<button class="btn sm" data-st="${s}">${esc(s)}(으)로</button>`).join('')}</div>` : '';
    const box = drawer(mod.title, `
      <div class="detail-head">${badge(r.status)} <b>${esc(DB.summary(r))}</b>
        <small>${esc(DB.memberName(r.owner))} · ${esc((DB.storeOf(r.store_id) || {}).name || '')} · 등록 ${dt(r.created_at)}</small></div>
      ${statusBtns}
      ${mod.id === 'crm' ? `<div class="pt-bar">${icon('medal', 16)} 이 판매건 적립 포인트 <b>${DB.salePoints(r)}</b> 포인트</div>` : ''}
      <dl class="kvs">${rows.join('')}</dl>
      ${follow}
      <section class="hist"><h4>처리 이력</h4>${(r.history || []).map(h => `<div>${dt(h.at)} · ${esc(DB.memberName(h.by))} · ${esc(h.act)}${h.status ? ' → ' + esc(h.status) : ''}${h.comment ? ` <span class="muted">"${esc(h.comment)}"</span>` : ''}</div>`).join('')}</section>
      <section class="comments"><h4>댓글</h4><div id="cmt-list"></div>
        <form id="cmt-form" class="cmt-form"><input name="b" placeholder="댓글 남기기" autocomplete="off"><button class="btn primary sm">남기기</button></form></section>
      <div class="row-btns">${canEdit ? `<button class="btn" data-edit>수정</button>` : ''}${(mine || DB.isFull()) ? `<button class="btn danger" data-del>삭제</button>` : ''}</div>
    `, { wide: true });

    const loadC = async () => {
      const cs = await DB.comments(id);
      $('#cmt-list', box).innerHTML = cs.length ? cs.map(c => `<div class="cmt"><b>${esc(DB.memberName(c.user_id))}</b> <small>${dt(c.created_at)}</small><p>${esc(c.body)}</p></div>`).join('') : '<p class="muted">아직 없음</p>';
    };
    loadC();
    $('#cmt-form', box).onsubmit = async e => { e.preventDefault(); const b = e.target.b.value.trim(); if (!b) return; await DB.addComment(id, b); e.target.reset(); loadC(); };
    $$('[data-st]', box).forEach(b => b.onclick = async () => {
      const st = b.dataset.st;
      const why = ['반려', '불일치', '미이행', '판매건 불일치', '차이 있음', '개통취소'].includes(st) ? prompt(`'${st}' 사유를 적어 주세요`) : '';
      if (why === null) return;
      await DB.setStatus(id, st, why || ''); toast(`'${st}'(으)로 바꿨습니다`, 'ok'); openDetail(mod, id); UI.refreshCounts();
      if (!location.hash.includes('/' + id)) UI.route();
    });
    const ed = $('[data-edit]', box); if (ed) ed.onclick = () => openForm(mod, r);
    const del = $('[data-del]', box); if (del) del.onclick = async () => {
      if (!(await confirmBox('이 기록을 지웁니다. 되돌릴 수 없습니다.', '삭제'))) return;
      await DB.remove(id); toast('삭제했습니다'); UI.route();
    };
    $$('[data-add]', box).forEach(b => b.onclick = () => openForm(DB.modOf(b.dataset.add), null, { sale: r.id, cust: r.data.cust }, () => openDetail(mod, id)));
    $$('[data-open]', box).forEach(a => a.onclick = e => { e.preventDefault(); const [m, x] = a.dataset.open.split(':'); openDetail(DB.modOf(m), x); });
  }

  // ── 목록 화면 ───────────────────────────────
  const dateOf = r => r.ref_date || UI.localDate(r.created_at);

  VIEWS.records = async (el, mod, sub) => {
    const st = (VIEWS.records.state[mod.id] ||= { q: '', status: '', store: '', from: '', to: '', file: '', follow: '' });
    let [rows, saleList] = await Promise.all([DB.list(mod.kind), sales(true)]);
    if (mod.mine) rows = rows.filter(r => r.owner === DB.me.uid);   // 판매 입력: 권한과 상관없이 내 건만
    const saleMap = Object.fromEntries(saleList.map(s => [s.id, s]));
    const showStore = DB.me.role !== 'staff' && !mod.mine;
    const fileFilter = (mod.fields || []).some(f => FILE_T.includes(f.type));
    // 판매일보: 후속 업무가 남은 건 표시용
    let openFollow = new Set();
    if (mod.links) {
      const all = await DB.listMany(C.FOLLOW.map(f => DB.modOf(f.mod).kind));
      C.FOLLOW.forEach(f => all[DB.modOf(f.mod).kind].forEach(x => { if (x.data.sale && !f.done.includes(x.status)) openFollow.add(x.data.sale); }));
    }

    const colDef = k => {
      if (k === '_owner') return { label: '담당', get: r => esc(DB.memberName(r.owner)) };
      if (k === '_store') return { label: '매장', get: r => esc((DB.storeOf(r.store_id) || {}).name || '') };
      if (k === '_sale') return { label: '판매건', get: r => esc(saleLabel(saleMap[r.data.sale])) || '<span class="muted">—</span>' };
      if (k === 'created') return { label: '요청일', get: r => md(r.created_at.slice(0, 10)) };
      if (k === 'status') return { label: '상태', get: r => badge(r.status) + (openFollow.has(r.id) ? ' <span class="badge amber" title="후속 업무 남음">후속</span>' : '') };
      const f = mod.fields.find(x => x.k === k) || { k, label: k };
      return { label: f.label.replace(/\(.*\)/, ''), get: r => { const v = k === 'ref_date' ? r.ref_date : r.data[k];
        if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '<span class="muted">—</span>';
        if (Array.isArray(v)) return esc(v.join(', '));
        if (f.type === 'money') return won(v); if (f.type === 'date') return md(v); if (f.type === 'check') return v ? '예' : '';
        return esc(String(v).slice(0, 40)); } };
    };
    const cols = mod.cols.filter(k => showStore || k !== '_store').map(k => ({ k, ...colDef(k) }));

    const draw = () => {
      const q = st.q.toLowerCase();
      const list = rows.filter(r => (!st.status || r.status === st.status) && (!st.store || r.store_id === st.store) && UI.inRange(dateOf(r), st)
        && (!st.file || (st.file === 'y') === hasFile(mod, r))
        && (!st.follow || openFollow.has(r.id))
        && (!q || JSON.stringify(r.data).toLowerCase().includes(q) || DB.memberName(r.owner).includes(q)));
      const sumF = mod.fields.find(f => f.type === 'money');
      const total = sumF ? list.reduce((a, r) => a + (Number(r.data[sumF.k]) || 0), 0) : 0;
      $('#rec-sum', el).innerHTML = `<b>${list.length}</b>건${sumF && total ? ` · ${esc(sumF.label)} 합계 <b>${won(total)}</b>` : ''}`;
      $('#rec-body', el).innerHTML = list.length ? list.map(r => `<tr data-id="${r.id}">${cols.map(c => `<td data-l="${esc(c.label)}">${c.get(r)}</td>`).join('')}<td class="att">${hasFile(mod, r) ? icon('clip', 14) : ''}</td></tr>`).join('')
        : `<tr><td colspan="${cols.length + 1}" class="empty">조건에 맞는 기록이 없습니다</td></tr>`;
      $$('#rec-body tr[data-id]', el).forEach(tr => tr.onclick = () => openDetail(mod, tr.dataset.id));
    };

    el.innerHTML = `
      <div class="view-head"><p class="hint">${esc(mod.desc || '')}</p>
        ${DB.canWrite(mod) ? `<button class="btn primary" id="rec-new">${icon('plus', 16)} 새로 등록</button>` : ''}</div>
      <div class="filters">
        <label class="search">${icon('search', 16)}<input id="f-q" placeholder="고객명·모델·내용 검색" value="${esc(st.q)}"></label>
        <span id="f-date"></span>
        <select id="f-status"><option value="">상태 전체</option>${mod.statuses.map(s => `<option ${s === st.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        ${showStore ? `<select id="f-store"><option value="">매장 전체</option>${DB.stores.filter(s => DB.seesAll() || s.region === DB.me.region).map(s => `<option value="${s.id}" ${s.id === st.store ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
        ${fileFilter ? `<select id="f-file"><option value="">첨부 전체</option><option value="y" ${st.file === 'y' ? 'selected' : ''}>첨부 있음</option><option value="n" ${st.file === 'n' ? 'selected' : ''}>첨부 없음</option></select>` : ''}
        ${mod.links ? `<label class="chk"><input type="checkbox" id="f-follow" ${st.follow ? 'checked' : ''}> 후속 업무 남은 건만</label>` : ''}
      </div>
      <div class="sum" id="rec-sum"></div>
      <div class="table-wrap"><table class="tbl"><thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}<th></th></tr></thead><tbody id="rec-body"></tbody></table></div>`;

    const bind = (id, k, ev = 'change', fn = v => v) => { const x = $('#' + id, el); if (x) x.addEventListener(ev, () => { st[k] = fn(x.type === 'checkbox' ? x.checked : x.value); draw(); }); };
    bind('f-q', 'q', 'input'); bind('f-status', 'status'); bind('f-store', 'store'); bind('f-file', 'file'); bind('f-follow', 'follow');
    UI.dateRange($('#f-date', el), st, draw, { label: (mod.fields.find(f => f.k === 'ref_date') || { label: '등록일' }).label.replace(/\(.*\)/, '') });
    const nb = $('#rec-new', el); if (nb) nb.onclick = () => openForm(mod);
    draw();
    if (sub) openDetail(mod, sub);
  };
  VIEWS.records.state = {};
  VIEWS._openForm = openForm;
  VIEWS._openDetail = openDetail;
  VIEWS._sales = sales;
})();
