// 배틀현황 — 삼성프리미엄 컨테스트 지점배틀(12/1~12/18)
// 지난달 엑셀 그대로: 18개 매장·두 팀(박대한·안승열)·매장별 목표(합계 260, 팀별 130)
// 배점: S26·S26+·S26울트라 = 전 용량 1점 / 폴드8·폴드8울트라·플립8 256 = 1점 / 플립6·S25엣지 256·폴드8울트라 512·플립8 512 = 2점 / Z플립7 = 4점(12/9 추가) (S26FE·폴드8 512 등은 제외)
// 전 매장 집계는 서버 함수 ggr_battle 로 받음(개인정보 없이 매장·모델·건수만) → 전 직원이 같은 숫자를 봄
(() => {
  const { esc, $, icon } = UI;

  // ── 배틀 설정(지난달 그대로) ───────────────────────────────
  // 매장: config STORES 의 id. t=목표(건), n=배틀 표기 이름
  const META = {
    s01: { t: 20, n: '신림' }, s03: { t: 15, n: '낙성대' }, s04: { t: 10, n: '사당' }, s02: { t: 20, n: '봉천' },
    s08: { t: 15, n: '남문' }, s09: { t: 10, n: '난곡' }, s05: { t: 20, n: '대림9' }, s06: { t: 10, n: '대림11' }, s07: { t: 10, n: '대림공원' },
    s11: { t: 20, n: '범계' }, s16: { t: 20, n: '일번가' }, s17: { t: 15, n: '관양' }, s19: { t: 15, n: '칠보' }, s15: { t: 10, n: '학원가' },
    s18: { t: 10, n: '비산' }, s13: { t: 10, n: '호계' }, s12: { t: 20, n: '범계2' }, s14: { t: 10, n: 'TG' },
  };
  const CFG = {
    title: '삼성프리미엄 컨테스트 지점배틀',
    period: { from: '2026-12-01', to: '2026-12-18' },
    incentive: 2000000,
    meta: META,
    teams: [
      { name: '박대한', stores: ['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's08', 's09'] },
      { name: '안승열', stores: ['s11', 's12', 's13', 's14', 's15', 's16', 's17', 's18', 's19'] },
    ],
  };

  // ── 모델명 → 배점 (코드 우선, 없으면 이름으로) ──
  //  S26 본편(S26·S26+·S26울트라)은 전 용량 1점. 그 외 기종은 재고상 256GB만 인정.
  const CODE = {
    'SM-F971N256': 1, 'SM-F976N256': 1, 'SM-F776N256': 1,   // Z Fold8 256 · Z Fold8 Ultra 256 · Z Flip8 256
    'SM-F741N256': 2, 'SM-S937N256': 2,                     // Z Flip6 256 · S25 Edge 256
    'SM-F976N512': 2, 'SM-F776N512': 2,                     // Z Fold8 Ultra 512 · Z Flip8 512
    'SM-F766N256': 4,                                       // Z Flip7 256 (12/9 추가)
  };
  function point(modelStr) {
    if (!modelStr) return 0;
    const code = (String(modelStr).match(/SM-[A-Za-z0-9]+/) || [])[0];
    const s = String(modelStr).toUpperCase().replace(/\s|GB/g, '');
    if (/S26FE/.test(s)) return 0;                                // S26FE 는 배틀 제외
    // S26 본편: 코드(SM-S942/S947/S948) 또는 이름 'S26' → 용량 무관 1점
    if (code && /^SM-S94[278]/i.test(code)) return 1;            // S26 · S26+ · S26울트라 (전 용량)
    if (/S26/.test(s)) return 1;                                  // 이름 기준(전 용량)
    if (code && CODE[code.toUpperCase()] != null) return CODE[code.toUpperCase()];
    // 이하 기종은 재고 기준 256GB만 인정
    if (/EDGE|엣지/.test(s)) return /256/.test(s) ? 2 : 0;        // S25 엣지 256
    if (/FLIP6|플립6/.test(s)) return 2;                          // 플립6(256만 존재)
    if (/^SM-F766/i.test(code || '') || /FLIP7|플립7/.test(s)) return 4;   // Z플립7 4점(12/9 추가)
    if (/512/.test(s)) {                                          // 512는 폴드8울트라·플립8만 2점
      if (/(FOLD8|폴드8)(ULTRA|울트라)/.test(s)) return 2;
      if (/FLIP8|플립8/.test(s)) return 2;
      return 0;
    }
    if (!/256/.test(s)) return 0;                                 // 아래는 모두 256만 인정
    if (/FOLD8|폴드8/.test(s)) return 1;                          // 와이드256·울트라256 모두 1점
    if (/FLIP8|플립8/.test(s)) return 1;
    return 0;
  }

  // ── 집계: 서버 함수로 전 매장 배틀 판매를 받아 팀·매장별로 합산 ──
  async function compute() {
    const rows = await DB.battleSales(CFG.period.from, CFG.period.to);   // [{store_id, model, n}]
    const store = {};
    Object.keys(META).forEach(id => {
      store[id] = { id, name: META[id].n, target: META[id].t, score: 0, cnt: 0, by: {} };
    });
    (rows || []).forEach(r => {
      const s = store[r.store_id]; if (!s) return;          // 배틀 매장만
      const p = point(r.model); if (!p) return;             // 배점 대상 기종만
      const n = Number(r.n) || 0;
      s.score += p * n; s.cnt += n;
      const key = p + '점';
      s.by[key] = (s.by[key] || 0) + n;
    });
    const teams = CFG.teams.map(t => {
      const stores = t.stores.map(id => store[id]).filter(Boolean)
        .sort((a, b) => b.score - a.score || b.cnt - a.cnt || b.target - a.target);
      const target = stores.reduce((a, s) => a + s.target, 0);
      const score = stores.reduce((a, s) => a + s.score, 0);
      const cnt = stores.reduce((a, s) => a + s.cnt, 0);
      return { name: t.name, target, score, cnt, remain: Math.max(0, target - cnt), stores };
    });
    teams.sort((a, b) => b.score - a.score || b.cnt - a.cnt);
    return { teams, store, cfg: CFG };
  }

  // 다른 화면(홈)에서 쓰도록 공개
  window.BATTLE = { cfg: CFG, point, compute };

  // ── 전체 화면 ───────────────────────────────────────────
  const pct = (a, b) => b ? Math.min(100, Math.round(a / b * 100)) : 0;
  const dday = () => {
    const end = new Date(CFG.period.to + 'T23:59:59+09:00'), now = new Date();
    const d = Math.ceil((end - now) / 86400000);
    return d > 0 ? `D-${d}` : d === 0 ? 'D-DAY' : '종료';
  };

  VIEWS.battle = async (el) => {
    el.innerHTML = '<p class="hint">배틀현황을 불러오는 중…</p>';
    let data;
    try { data = await compute(); }
    catch (e) { el.innerHTML = `<p class="hint">집계를 불러오지 못했습니다. ${esc(e.message || '')}<br><small class="muted">서버에 ggr_battle 함수가 등록돼 있어야 합니다(sql/05).</small></p>`; return; }
    const { teams } = data;
    const period = `${CFG.period.from.slice(5).replace('-', '/')}~${CFG.period.to.slice(5).replace('-', '/')}`;
    const lead = teams[0], tie = teams.length > 1 && teams[0].score === teams[1].score;

    const teamCard = (tm, i) => {
      const win = i === 0 && !tie && tm.score > 0;
      return `
      <div class="bt-team ${win ? 'lead' : ''}">
        <div class="bt-team-top">
          <span class="bt-rank">${win ? '🏆' : i + 1}</span>
          <b>${esc(tm.name)}팀</b>
          <span class="bt-score">${tm.score}<em>점</em></span>
        </div>
        <div class="bt-team-sub">
          <span>누적 ${tm.cnt}건 / 목표 ${tm.target}건</span>
          <span class="${tm.remain ? '' : 'done'}">${tm.remain ? `잔여 ${tm.remain}건` : '목표 달성'}</span>
        </div>
        <div class="bt-bar"><i style="width:${pct(tm.cnt, tm.target)}%"></i></div>
        <table class="bt-stores">
          <thead><tr><th>매장</th><th>스코어</th><th>누적/목표</th><th>달성</th></tr></thead>
          <tbody>${tm.stores.map(s => `
            <tr>
              <td>${esc(s.name)}</td>
              <td><b>${s.score}</b></td>
              <td>${s.cnt}/${s.target}</td>
              <td><span class="bt-mini"><i style="width:${pct(s.cnt, s.target)}%"></i></span><small>${pct(s.cnt, s.target)}%</small></td>
            </tr>`).join('')}</tbody>
        </table>
      </div>`;
    };

    el.innerHTML = `
      <div class="bt-head">
        <div>
          <h2>${esc(CFG.title)}</h2>
          <p class="muted">${period} · 승리지점 인센티브 ${(CFG.incentive / 10000).toLocaleString('ko-KR')}만원</p>
        </div>
        <span class="bt-dday">${dday()}</span>
      </div>
      <div class="bt-teams">${teams.map(teamCard).join('')}</div>
      <div class="bt-legend">
        <b>배점</b>
        <span class="tag1">1점</span> S26·S26+·S26울트라(전 용량) · 폴드8·폴드8울트라·플립8(256)
        <span class="tag2">2점</span> 플립6 · S25엣지(256) · 폴드8울트라·플립8(512)
        <span class="tag4">4점</span> Z플립7
        <small class="muted">· S26FE·폴드8 512·타 기종은 집계 제외 (S26 본편은 전 용량)</small>
      </div>`;
  };
})();
