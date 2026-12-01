// 홈 — 판매 등록 → 후속 업무 → 실적 흐름 + 오늘 할 일
(() => {
  const C = window.CFG;
  const { esc, $, $$, won, md, icon, badge } = UI;

  VIEWS.home = async (el) => {
    const me = DB.me, t = DB.today(), ym = t.slice(0, 7);
    const kinds = ['sale', 'attend', 'notice', 'policyboard', ...C.FOLLOW.map(f => DB.modOf(f.mod).kind)];
    const all = await DB.listMany([...new Set(kinds)]);
    const sales = all.sale.filter(r => r.ref_date && r.ref_date.slice(0, 7) === ym);
    const ok = sales.filter(r => r.status === '개통'), cancel = sales.filter(r => r.status === '개통취소');
    const todayOk = ok.filter(r => r.ref_date === t);
    const todayN = todayOk.length;
    const byType = {}; ok.forEach(r => { const k = r.data.type || '기타'; byType[k] = (byType[k] || 0) + 1; });

    // 오늘 집계 — 유형별 / 매장별 / 판매사별 (건수만, 개인정보 아님)
    const tType = {}; todayOk.forEach(r => { const k = r.data.type || '기타'; tType[k] = (tType[k] || 0) + 1; });
    const tStore = {}, tSeller = {};
    todayOk.forEach(r => { tStore[r.store_id] = (tStore[r.store_id] || 0) + 1; tSeller[r.owner] = (tSeller[r.owner] || 0) + 1; });
    const tStoreRank = Object.entries(tStore).sort((a, b) => b[1] - a[1]);
    const tSellerRank = Object.entries(tSeller).sort((a, b) => b[1] - a[1]);
    const todayTypeStr = Object.entries(tType).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ');
    // 상위 5위만, 매장이 많아도 조잡하지 않게 나머지는 한 줄로 접음. 1~3위는 금·은·동 원형 배지(이모지 대신 CSS).
    const rankList = (arr, nameFn, unit) => arr.length
      ? `<ol class="trank">${arr.slice(0, 5).map(([k, n], i) => `<li class="${i === 0 ? 'first' : ''}"><span class="rk r${i + 1}">${i + 1}</span><span class="nm">${esc(nameFn(k))}</span><b>${n}</b></li>`).join('')}${arr.length > 5 ? `<li class="rest">그 외 ${arr.length - 5}${unit} 개통</li>` : ''}</ol>`
      : '<p class="muted">아직 오늘 개통이 없습니다</p>';

    // 후속 업무 남은 일
    const follow = C.FOLLOW.map(f => {
      const m = DB.modOf(f.mod), rs = all[m.kind].filter(r => !f.done.includes(r.status));
      const late = rs.filter(r => r.ref_date && r.ref_date < t);
      return { m, n: rs.length, late: late.length };
    });
    // 판매건인데 해피콜이 없는 건
    const hcSales = new Set(all.happycall.map(r => r.data.sale));
    const noHc = ok.filter(r => !hcSales.has(r.id)).length;

    const read = await DB.myReads();
    const unread = all.notice.filter(r => !read.has(r.id));
    const pend = DB.canApprove() ? await VIEWS._pending() : [];
    const att = all.attend.filter(r => r.owner === me.uid && r.ref_date === t);
    const inR = att.find(r => r.data.type === 'in'), outR = att.find(r => r.data.type === 'out');

    // 매장별 실적(점장·관리자)
    let storeRank = '';
    if (me.role !== 'staff') {
      const by = {}; ok.forEach(r => { by[r.store_id] = (by[r.store_id] || 0) + 1; });
      const arr = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const max = arr.length ? arr[0][1] : 1;
      storeRank = `<div class="card"><h3>매장별 이번 달 개통</h3>${arr.length ? arr.map(([s, n]) => `<div class="bar-row"><span>${esc((DB.storeOf(s) || {}).name || s)}</span><div class="bar"><i style="width:${n / max * 100}%"></i></div><b>${n}</b></div>`).join('') : '<p class="muted">아직 없음</p>'}</div>`;
    }

    // 판매 실적 랭킹 · 오비 우수 사원 랭킹(전 직원, 이번 달 — 건수만)
    const perf = await DB.perf(ym);
    const saleRank = [...perf].sort((a, b) => b.saleOk - a.saleOk).filter(p => p.saleOk > 0);
    const smax = saleRank.length ? Math.max(1, saleRank[0].saleOk) : 1;
    const obRank = [...perf].sort((a, b) => (b.obSuccess - a.obSuccess) || (b.obOk - a.obOk)).filter(p => p.obSuccess > 0 || p.obOk > 0);
    const omax = obRank.length ? Math.max(1, obRank[0].obSuccess, obRank[0].obOk) : 1;
    const saleRankCard = `<div class="card"><h3>${icon('medal', 16)} 판매 실적 랭킹 <small class="muted">이번 달 개통</small></h3>${saleRank.length ? saleRank.slice(0, 8).map((p, i) => `<div class="bar-row"><span class="br-nm"><span class="rk r${i + 1}">${i + 1}</span><span class="t">${esc(p.name)}</span></span><div class="bar"><i style="width:${p.saleOk / smax * 100}%"></i></div><b>${p.saleOk}</b></div>`).join('') : '<p class="muted">아직 개통 실적이 없습니다</p>'}</div>`;
    const obRankCard = `<div class="card"><h3>${icon('target', 16)} 오비 우수 사원 랭킹 <small class="muted">이번 달 성공건</small></h3>${obRank.length ? obRank.slice(0, 8).map((p, i) => `<div class="bar-row"><span class="br-nm"><span class="rk r${i + 1}">${i + 1}</span><span class="t">${esc(p.name)}</span></span><div class="bar"><i style="width:${p.obSuccess / omax * 100}%"></i></div><b>${p.obSuccess}</b></div>`).join('') : '<p class="muted">아직 오비 성공건이 없습니다</p>'}</div>`;

    // 배틀현황 요약(팀별 최종 스코어·잔여 목표만) — 서버 함수 없으면 조용히 숨김
    let battleCard = '';
    if (window.BATTLE) {
      try {
        const bd = await window.BATTLE.compute();
        const end = new Date(window.BATTLE.cfg.period.to + 'T23:59:59+09:00');
        const dd = Math.ceil((end - new Date()) / 86400000);
        if (dd >= 0) {
          const ddTxt = dd > 0 ? `D-${dd}` : 'D-DAY';
          const tie = bd.teams.length > 1 && bd.teams[0].score === bd.teams[1].score;
          battleCard = `<a class="battle-home" href="#/battle">
            <div class="bh-top"><h3>${icon('target', 16)} 삼성프리미엄 지점배틀</h3><span class="bh-dday">${ddTxt}</span></div>
            <div class="bh-teams">${bd.teams.map((tm, i) => `
              <div class="bh-team ${i === 0 && !tie && tm.score > 0 ? 'lead' : ''}">
                <span class="bh-name">${i === 0 && !tie && tm.score > 0 ? '🏆 ' : ''}${esc(tm.name)}팀</span>
                <span class="bh-score">${tm.score}<em>점</em></span>
                <span class="bh-remain">${tm.remain ? `잔여 ${tm.remain}건` : '목표 달성'}</span>
              </div>`).join('')}</div>
          </a>`;
        }
      } catch (e) { battleCard = ''; }
    }

    el.innerHTML = `
      ${battleCard}
      <div class="hello"><b>${esc(me.name)}</b>님, ${t.slice(5).replace('-', '월 ')}일입니다.
        <span class="att-chip ${inR ? 'on' : ''}">${inR ? `출근 ${esc(inR.data.time)}${outR ? ` · 퇴근 ${esc(outR.data.time)}` : ''}` : '아직 출근 전'}</span>
        ${!inR ? `<a class="btn sm primary" href="#/attend">출근하기</a>` : ''}</div>

      <div class="flow">
        <a class="flow-step" href="#/crm">
          <small>1단계</small><h3>${icon('book')} 판매 등록</h3>
          <div class="big">${todayN}<em>건 오늘</em></div>
          <p>이번 달 개통 ${ok.length}건</p>
          <span class="btn primary sm" data-new-sale>${icon('plus', 14)} 판매 입력</span>
        </a>
        <div class="flow-arrow">›</div>
        <div class="flow-step">
          <small>2단계</small><h3>${icon('list')} 후속 업무 남은 일</h3>
          ${follow.map(f => `<a class="follow-line" href="#/${f.m.id}"><span>${esc(f.m.title)}</span><b>${f.n}</b>${f.late ? `<span class="badge red">기한 지남 ${f.late}</span>` : ''}</a>`).join('')}
          <a class="follow-line" href="#/happycall"><span>해피콜 안 올린 판매건</span><b>${noHc}</b></a>
        </div>
        <div class="flow-arrow">›</div>
        <div class="flow-step">
          <small>3단계</small><h3>${icon('wallet')} 이번 달 실적</h3>
          <div class="big">${ok.length}<em>건 개통</em></div>
          <p>${Object.entries(byType).map(([k, n]) => `${esc(k)} ${n}`).join(' · ') || '유형별 집계 없음'}</p>
          <p class="muted">개통취소 ${cancel.length}건</p>
        </div>
      </div>

      <div class="today">
        <div class="today-top">
          <h3>오늘 실적 <span class="td-date">${t.slice(5).replace('-', '/')} 기준</span></h3>
          <div class="td-sum"><b>${todayN}</b><em>건 개통</em>${todayTypeStr ? `<span class="muted">${esc(todayTypeStr)}</span>` : ''}</div>
        </div>
        <div class="today-grid">
          <div class="tcard"><h4>매장 랭킹</h4>${rankList(tStoreRank, s => (DB.storeOf(s) || {}).name || s, '곳')}</div>
          <div class="tcard"><h4>판매사 랭킹</h4>${rankList(tSellerRank, u => DB.memberName(u), '명')}</div>
        </div>
      </div>

      <div class="card" id="home-todo"></div>

      <div class="cards">
        ${DB.canApprove() ? `<div class="card"><h3>승인 대기 <b class="num">${pend.length}</b></h3>
          ${pend.slice(0, 6).map(p => `<a class="line" href="#/${p.mod.id}/${p.r.id}">${badge(p.r.status)} <span>${esc(p.mod.title)} · ${esc(DB.summary(p.r)).slice(0, 26)}</span><small>${esc(DB.memberName(p.r.owner))}</small></a>`).join('') || '<p class="muted">없음</p>'}
          ${pend.length ? '<a class="more" href="#/approvals">승인함 열기 ›</a>' : ''}</div>` : ''}
        <div class="card"><h3>안 읽은 공지·정책 <b class="num">${unread.length}</b></h3>
          ${unread.slice(0, 6).map(r => `<a class="line" href="#/${r.kind === 'notice' ? 'notice' : 'policyboard'}/${r.id}">${r.data.pin ? '<span class="badge red">필독</span>' : ''}<span>${esc(r.data.title)}</span><small>${md(r.created_at.slice(0, 10))}</small></a>`).join('') || '<p class="muted">모두 읽었습니다</p>'}</div>
        ${saleRankCard}
        ${obRankCard}
        ${storeRank}
      </div>`;

    await VIEWS._todoBoard($('#home-todo', el), { compact: true });
    const ns = $('[data-new-sale]', el);
    if (ns) ns.onclick = e => { e.preventDefault(); e.stopPropagation(); VIEWS._openForm(DB.modOf('crm')); };
  };
})();
