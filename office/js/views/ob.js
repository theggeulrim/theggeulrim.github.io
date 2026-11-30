// OB방(아웃바운드) — 녹취 등록 → AI 1차 판정(정상오비·비정상오비) → 일 5건·성공건 집계
(() => {
  const C = window.CFG;
  const { esc, $, $$, md, icon, badge, toast, drawer, closeDrawer, confirmBox } = UI;
  const mod = () => DB.modOf('ob');

  // 영업 상담으로 볼 수 있는 낱말(실질 상담 내용 1차 확인용)
  const KW = ['요금','기기','단말','휴대폰','폰','스마트폰','갤럭시','아이폰','번호이동','기변','기기변경','신규','가입','개통',
    '혜택','할인','지원금','공시','선택약정','약정','결합','부가','보험','사은','단가','출고','상담','안내','방문','재통화','견적','비교','상품'];

  // ── AI 1차 판정(규칙 기반) ─────────────────────
  // 녹취 음성 자체 분석(STT)은 서버 연동 후. 지금은 통화시간·필수 첨부·중복·상담 내용 입력으로 판정
  function analyze(r, list) {
    const d = r.data || {}, secs = Number(d.secs) || 0, reasons = [];
    let ok = true;
    if (!d.rec) { ok = false; reasons.push('상담 녹취 파일 없음 (필수)'); }
    if (!d.calllog) { ok = false; reasons.push('통화 이력 캡처 없음 (필수)'); }
    if (secs < 20) { ok = false; reasons.push(`통화시간 ${secs}초 — 최소 20초 미달`); }
    else reasons.push(`통화시간 ${secs}초 (20초 이상)`);
    if (d.rec && d.calllog) reasons.push('녹취 파일·통화 이력 첨부 확인');
    const txt = (d.summary || '').trim();
    const hit = KW.some(k => txt.includes(k));
    if (txt.length < 15 || !hit) { ok = false; reasons.push('실질 영업 상담 내용 확인 불가 — 상담 내용을 구체적으로 적어 주세요'); }
    else reasons.push('상품 안내·영업 상담 내용 확인');
    const ph = (d.phone || '').replace(/[^0-9]/g, '');
    if (ph) {
      const dup = (list || []).find(x => x.id !== r.id && x.owner === r.owner && x.status === '정상오비'
        && (x.data.phone || '').replace(/[^0-9]/g, '') === ph
        && (x.ref_date || '').slice(0, 7) === (r.ref_date || '').slice(0, 7)
        && (x.created_at || '') < (r.created_at || ''));
      if (dup) { ok = false; reasons.push('동일 고객 중복 활동 — 이번 달 같은 번호로 이미 인정된 건이 있습니다'); }
    }
    return { at: new Date().toISOString(), by: 'AI(규칙 기반)', verdict: ok ? '정상오비' : '비정상오비', secs, reasons, engine: 'rule' };
  }

  async function runAnalyze(r) {
    const list = await DB.list('ob');
    const ai = analyze(r, list);
    const next = { ...r, status: ai.verdict, data: { ...r.data, ai } };
    await DB.save('ob', next);
    return next;
  }

  const afterSave = async saved => {
    try { const a = await runAnalyze(saved); toast('AI 판정: ' + a.status, a.status === '정상오비' ? 'ok' : 'bad'); }
    catch (e) { toast('AI 판정 중 문제: ' + e.message, 'bad'); }
    UI.route(); UI.refreshCounts();
  };

  // ── 상세 ───────────────────────────────────
  async function detail(id) {
    const r = await DB.get(id);
    if (!r) { toast('볼 수 없거나 지워진 기록입니다', 'bad'); return; }
    DB.log('열람', 'ob', id);
    const d = r.data || {}, ai = d.ai;
    const recU = await DB.fileUrl(d.rec), logU = await DB.fileUrl(d.calllog);
    const canAI = DB.canApprove() || r.owner === DB.me.uid;
    const canOv = DB.canApprove();
    const saleU = d.sale ? `#/crm/${d.sale}` : '';
    const box = drawer('OB 상세', `
      <div class="detail-head">${badge(r.status)} <b>${esc(d.cust || '(고객명 없음)')} · ${esc(d.phone || '')}</b>
        <small>${esc(DB.memberName(r.owner))} · ${esc((DB.storeOf(r.store_id) || {}).name || '')} · 통화일 ${esc(r.ref_date || '')}</small></div>
      <div class="ob-ai ${ai ? (ai.verdict === '정상오비' ? 'ok' : 'bad') : 'wait'}">
        <h4>${icon('sparkles', 16)} AI 판정 ${ai ? badge(ai.verdict) : '<span class="badge amber">분석 대기</span>'}</h4>
        ${ai ? `<ul class="ob-reasons">${ai.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          <small class="muted">${esc(ai.by)} · ${esc((ai.at || '').slice(0, 16).replace('T', ' '))}</small>` : '<p class="muted">아직 분석하지 않았습니다.</p>'}
        <p class="muted ob-note">※ 지금은 통화시간·필수 첨부·중복·상담 내용 입력을 기준으로 1차 자동 판정합니다. 녹취 음성 자체(STT) 분석은 서버 연동 후 적용되며, 최종 인정은 점장·관리자가 확인합니다.</p>
        <div class="ob-acts">${canAI ? `<button class="btn sm" data-ai>AI 다시 분석</button>` : ''}
          ${canOv ? ['정상오비', '비정상오비'].filter(s => s !== r.status).map(s => `<button class="btn sm" data-ov="${s}">${esc(s)}(으)로 수동 변경</button>`).join('') : ''}</div>
      </div>
      <dl class="kvs">
        <div class="kv"><dt>통화시간</dt><dd>${d.secs ? esc(d.secs) + '초' : '<span class="muted">—</span>'}</dd></div>
        <div class="kv"><dt>실적 성공건</dt><dd>${d.success ? '<span class="badge green">성공</span>' : '<span class="muted">아니오</span>'}</dd></div>
        ${d.sale ? `<div class="kv wide"><dt>연결 판매건</dt><dd><a href="${saleU}">판매건 보기 ›</a></dd></div>` : ''}
        <div class="kv wide"><dt>상담 내용</dt><dd>${d.summary ? `<div class="pre">${esc(d.summary)}</div>` : '<span class="muted">—</span>'}</dd></div>
        <div class="kv wide"><dt>상담 녹취</dt><dd>${recU ? `<audio controls src="${recU}"></audio>` : (d.rec ? `${icon('clip', 14)} ${esc(d.rec.name)} <small class="muted">(시험 모드: 파일은 보관 안 함)</small>` : '<span class="muted">없음</span>')}</dd></div>
        <div class="kv wide"><dt>통화 이력 캡처</dt><dd>${logU ? `<a href="${logU}" target="_blank"><img class="thumb" src="${logU}" alt=""></a>` : (d.calllog ? `${icon('clip', 14)} ${esc(d.calllog.name)} <small class="muted">(시험 모드: 파일은 보관 안 함)</small>` : '<span class="muted">없음</span>')}</dd></div>
        ${d.memo ? `<div class="kv wide"><dt>메모</dt><dd><div class="pre">${esc(d.memo)}</div></dd></div>` : ''}
      </dl>
      <section class="hist"><h4>처리 이력</h4>${(r.history || []).map(h => `<div>${esc((h.at || '').slice(0, 16).replace('T', ' '))} · ${esc(DB.memberName(h.by))} · ${esc(h.act)}${h.status ? ' → ' + esc(h.status) : ''}${h.comment ? ` <span class="muted">"${esc(h.comment)}"</span>` : ''}</div>`).join('')}</section>
      <div class="row-btns">${(r.owner === DB.me.uid || DB.canApprove()) ? `<button class="btn" data-edit>수정</button>` : ''}${(r.owner === DB.me.uid || DB.me.role === 'admin') ? `<button class="btn danger" data-del>삭제</button>` : ''}</div>
    `, { wide: true });

    const aiBtn = $('[data-ai]', box);
    if (aiBtn) aiBtn.onclick = async () => { aiBtn.disabled = true; aiBtn.textContent = '분석 중…';
      const n = await runAnalyze(r); toast('AI 판정: ' + n.status, n.status === '정상오비' ? 'ok' : 'bad'); detail(id); UI.refreshCounts(); };
    $$('[data-ov]', box).forEach(b => b.onclick = async () => {
      const s = b.dataset.ov, why = prompt(`'${s}'(으)로 수동 변경하는 사유를 적어 주세요`);
      if (why === null) return;
      await DB.setStatus(id, s, why || ''); toast(`'${s}'(으)로 바꿨습니다`, 'ok'); detail(id); UI.refreshCounts();
    });
    const ed = $('[data-edit]', box); if (ed) ed.onclick = () => VIEWS._openForm(mod(), r, {}, afterSave);
    const del = $('[data-del]', box); if (del) del.onclick = async () => {
      if (!(await confirmBox('이 OB 기록을 지웁니다. 되돌릴 수 없습니다.', '삭제'))) return;
      await DB.remove(id); toast('삭제했습니다'); UI.route();
    };
  }

  // ── 메인 화면 ───────────────────────────────
  VIEWS.ob = async (el, m, sub) => {
    const me = DB.me, t = DB.today(), ym = t.slice(0, 7);
    const [rows, perf] = await Promise.all([DB.list('ob'), DB.perf(ym)]);
    const mineP = perf.find(p => p.uid === me.uid) || { days: {}, obOk: 0, obSuccess: 0, obTotal: 0, obBad: 0 };
    const td = mineP.days[t] || { t: 0, ok: 0 };
    const shortT = Math.max(0, 5 - td.ok);
    const succ = mineP.obSuccess || 0;
    const tiers = [3, 5, 10], reached = tiers.filter(n => succ >= n), nextTier = tiers.find(n => succ < n);

    // 성공 랭킹(전 직원, 이번 달) — 건수만
    const rank = [...perf].sort((a, b) => (b.obSuccess - a.obSuccess) || (b.obOk - a.obOk)).filter(p => p.obTotal > 0 || p.obSuccess > 0);
    const rmax = rank.length ? Math.max(1, rank[0].obSuccess, rank[0].obOk) : 1;
    const rankCard = `<div class="card"><h3>${icon('medal', 16)} 오비 우수 사원 랭킹 <small class="muted">이번 달 성공건</small></h3>
      ${rank.length ? rank.slice(0, 8).map((p, i) => `<div class="bar-row"><span>${i < 3 ? ['🥇', '🥈', '🥉'][i] + ' ' : ''}${esc(p.name)}</span>
        <div class="bar"><i style="width:${p.obSuccess / rmax * 100}%"></i></div><b>${p.obSuccess}</b></div>`).join('')
        + '<small class="muted">막대: 성공건 · 성공건 뒤 숫자가 이번 달 누적</small>' : '<p class="muted">아직 성공건이 없습니다</p>'}</div>`;

    // 전 직원 일 5건 현황(점장·관리자) — 등록/인정/성공/부족분(일 5건 기준, 활동한 날 기준)
    let teamCard = '';
    if (me.role !== 'staff') {
      const team = [...perf].filter(p => p.obTotal > 0 || p.region === me.region || me.role === 'admin')
        .sort((a, b) => b.obOk - a.obOk);
      const shortOf = p => Object.values(p.days || {}).reduce((a, x) => a + Math.max(0, 5 - x.ok), 0);
      teamCard = `<div class="card wide-card"><h3>${icon('target', 16)} 전 직원 일 5건 현황 <small class="muted">이번 달</small></h3>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th><th>매장</th><th>등록</th><th>인정</th><th>성공</th><th>부족분</th></tr></thead>
        <tbody>${team.map(p => { const s = shortOf(p);
          return `<tr><td data-l="이름">${esc(p.name)}</td><td data-l="매장">${esc((DB.storeOf(p.store_id) || {}).name || '')}</td><td data-l="등록">${p.obTotal}</td>
            <td data-l="인정"><b>${p.obOk}</b></td><td data-l="성공">${p.obSuccess ? `<span class="badge green">${p.obSuccess}</span>` : 0}</td>
            <td data-l="부족분">${s ? `<span class="badge red">${s}건</span>` : '<span class="badge green">충족</span>'}</td></tr>`; }).join('')
          || '<tr><td colspan="6" class="empty">자료 없음</td></tr>'}</tbody></table></div>
        <small class="muted">부족분 = 활동한 날마다 (5 − 인정 건수)를 더한 값 · 월말 정산 차감 참고용. 아예 등록이 없는 날은 별도 확인이 필요합니다.</small></div>`;
    }

    // 내 일자별 현황(이번 달)
    const myDays = Object.entries(mineP.days || {}).filter(([dkey]) => dkey.slice(0, 7) === ym).sort((a, b) => b[0].localeCompare(a[0]));
    const myDayCard = `<div class="card wide-card"><h3>${icon('calendar', 16)} 내 일자별 OB 현황 <small class="muted">이번 달</small></h3>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>등록</th><th>인정(정상오비)</th><th>미달</th></tr></thead>
      <tbody>${myDays.length ? myDays.map(([dkey, v]) => { const s = Math.max(0, 5 - v.ok);
        return `<tr><td data-l="날짜">${esc(md(dkey))}</td><td data-l="등록">${v.t}</td><td data-l="인정">${`<b>${v.ok}</b>`}</td><td data-l="미달">${s ? `<span class="badge red">${s}건 미달</span>` : '<span class="badge green">충족</span>'}</td></tr>`; }).join('')
        : '<tr><td colspan="4" class="empty">이번 달 등록한 OB가 없습니다</td></tr>'}</tbody></table></div></div>`;

    // OB 목록
    const showOwner = me.role !== 'staff';
    const listRows = rows.map(r => { const d = r.data || {};
      return `<tr data-id="${r.id}"><td data-l="통화일">${esc(md(r.ref_date))}</td><td data-l="고객">${esc(d.cust || '')}</td>
        <td data-l="전화">${esc(d.phone || '')}</td><td data-l="통화시간">${d.secs ? esc(d.secs) + '초' : ''}</td>
        <td data-l="성공">${d.success ? '<span class="badge green">성공</span>' : ''}</td>
        ${showOwner ? `<td data-l="담당">${esc(DB.memberName(r.owner))}</td>` : ''}<td data-l="상태">${badge(r.status)}</td></tr>`;
    }).join('');

    el.innerHTML = `
      <div class="view-head"><p class="hint">${esc(m.desc || '')}</p>
        ${DB.canWrite(m) ? `<button class="btn primary" id="ob-new">${icon('plus', 16)} 새 OB 등록</button>` : ''}</div>

      <div class="cards">
        <div class="card ob-stat"><h3>${icon('target', 16)} 오늘 내 OB</h3>
          <div class="big">${td.ok}<em>건 인정</em></div>
          <p>오늘 등록 ${td.t}건 · 목표 5건 ${shortT ? `<span class="badge red">${shortT}건 미달</span>` : '<span class="badge green">충족</span>'}</p>
          <p class="muted">이번 달 인정 ${mineP.obOk}건 · 비정상 ${mineP.obBad || 0}건</p></div>
        <div class="card ob-stat"><h3>${icon('medal', 16)} 내 이번 달 성공건</h3>
          <div class="big">${succ}<em>건 성공</em></div>
          <p>도달 단계: ${reached.length ? reached.map(n => `<span class="badge green">${n}건</span>`).join(' ') : '<span class="muted">아직 없음</span>'}</p>
          <p class="muted">${nextTier ? `다음 단계(${nextTier}건)까지 ${nextTier - succ}건` : '최고 단계(10건) 도달'}</p></div>
        ${rankCard}
      </div>

      ${teamCard}
      ${myDayCard}

      <div class="card wide-card"><h3>OB 목록 <small class="muted">${showOwner ? (me.role === 'admin' ? '전 매장' : '내 지역') : '내 건'}</small></h3>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>통화일</th><th>고객</th><th>전화</th><th>통화시간</th><th>성공</th>${showOwner ? '<th>담당</th>' : ''}<th>상태</th></tr></thead>
        <tbody id="ob-body">${listRows || `<tr><td colspan="${showOwner ? 7 : 6}" class="empty">등록된 OB가 없습니다</td></tr>`}</tbody></table></div></div>`;

    const nb = $('#ob-new', el); if (nb) nb.onclick = () => VIEWS._openForm(mod(), null, {}, afterSave);
    $$('#ob-body tr[data-id]', el).forEach(tr => tr.onclick = () => detail(tr.dataset.id));
    if (sub) detail(sub);
  };

  VIEWS._obAnalyze = runAnalyze;
})();
