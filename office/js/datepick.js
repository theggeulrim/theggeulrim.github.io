// 날짜 조회 공통: [전체보기] + 달력에서 날짜 고르기(하루 또는 기간, 최대 30일)
// 사용: UI.dateRange(자리, 상태객체, 바뀔 때 함수, { label, max })  → 상태객체.from / .to 에 'YYYY-MM-DD' (비면 전체)
//       UI.inRange('YYYY-MM-DD', 상태객체) → 고른 범위 안이면 true
(() => {
  const { esc, $, $$, icon, toast } = UI;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const add = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const diff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  const short = s => s ? `${+s.slice(5, 7)}/${+s.slice(8)}` : '';

  UI.inRange = (d, st) => {
    if (!st || !st.from) return true;
    if (!d) return false;
    d = d.slice(0, 10);
    return d >= st.from && d <= (st.to || st.from);
  };
  // 시각(ISO) → 이 컴퓨터 기준 날짜
  UI.localDate = iso => iso ? ymd(new Date(iso)) : '';

  UI.dateRange = (host, st, onChange, opt = {}) => {
    const max = opt.max || 30, label = opt.label || '날짜';
    let pick = null;           // 첫 번째로 누른 날(기간 고르는 중)
    let view = (st.from || DB.today()).slice(0, 7);
    const text = () => !st.from ? '전체' : (!st.to || st.to === st.from) ? short(st.from) : `${short(st.from)} ~ ${short(st.to)} (${diff(st.from, st.to) + 1}일)`;

    const paint = () => {
      host.innerHTML = `<div class="dr">
        <button type="button" class="dr-btn ${st.from ? 'on' : ''}" data-dr-open>${icon('calendar', 15)} ${esc(label)}: <b>${esc(text())}</b></button>
        ${st.from ? `<button type="button" class="btn sm" data-dr-all>전체보기</button>` : ''}
      </div>`;
      $('[data-dr-open]', host).onclick = e => { e.stopPropagation(); open(); };
      const a = $('[data-dr-all]', host); if (a) a.onclick = () => { st.from = ''; st.to = ''; paint(); onChange(); };
    };

    const close = () => { const p = $('.dr-pop'); if (p) p.remove(); document.removeEventListener('click', outside); };
    const outside = e => { const p = $('.dr-pop'); if (p && !p.contains(e.target)) close(); };

    function open() {
      close(); pick = null;
      const pop = document.createElement('div'); pop.className = 'dr-pop';
      document.body.appendChild(pop);
      const r = host.getBoundingClientRect();
      const w = Math.min(310, window.innerWidth - 16);
      pop.style.width = w + 'px';
      pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
      pop.style.top = (r.bottom + window.scrollY + 6) + 'px';
      drawPop(pop);
      setTimeout(() => document.addEventListener('click', outside), 0);
    }

    function drawPop(pop) {
      const t = DB.today();
      const [y, m] = view.split('-').map(Number);
      const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
      const from = pick || st.from, to = pick ? '' : (st.to || st.from);
      const cells = [];
      for (let i = 0; i < first; i++) cells.push('<span></span>');
      for (let d = 1; d <= days; d++) {
        const s = `${view}-${pad(d)}`;
        const inR = from && to && s >= from && s <= to;
        const far = pick && Math.abs(diff(pick, s)) >= max;
        cells.push(`<button type="button" data-d="${s}" class="${s === t ? 'today' : ''} ${inR ? 'in' : ''} ${s === from || s === to ? 'edge' : ''} ${far ? 'far' : ''} ${(first + d - 1) % 7 === 0 ? 'sun' : ''}">${d}</button>`);
      }
      pop.innerHTML = `
        <div class="dr-head"><button type="button" class="icon-btn" data-m="-1" aria-label="지난 달">‹</button><b>${y}년 ${m}월</b><button type="button" class="icon-btn" data-m="1" aria-label="다음 달">›</button></div>
        <div class="dr-grid">${WD.map(w => `<i>${w}</i>`).join('')}${cells.join('')}</div>
        <p class="dr-help">${pick ? `<b>${short(pick)}</b> 시작 · 끝 날짜를 누르세요 (최대 ${max}일)` : `하루는 같은 날을 두 번, 기간은 시작·끝 날짜를 누르세요 (최대 ${max}일)`}</p>
        <div class="dr-foot">
          <button type="button" class="btn sm" data-q="today">오늘</button>
          ${pick ? `<button type="button" class="btn sm" data-q="one">${short(pick)} 하루만</button>` : ''}
          <button type="button" class="btn sm" data-q="all">전체보기</button>
          <button type="button" class="btn sm primary" data-q="close">닫기</button>
        </div>`;
      $$('[data-m]', pop).forEach(b => b.onclick = e => { e.stopPropagation(); const d = new Date(y, m - 1 + +b.dataset.m, 1); view = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; drawPop(pop); });
      $$('[data-d]', pop).forEach(b => b.onclick = e => {
        e.stopPropagation();
        const s = b.dataset.d;
        if (!pick) { pick = s; drawPop(pop); return; }
        let a = pick, z = s; if (z < a) [a, z] = [z, a];
        if (diff(a, z) >= max) { z = add(a, max - 1); toast(`최대 ${max}일까지 볼 수 있어 ${short(a)} ~ ${short(z)}로 맞췄습니다`); }
        st.from = a; st.to = z; pick = null; close(); paint(); onChange();
      });
      $$('[data-q]', pop).forEach(b => b.onclick = e => {
        e.stopPropagation();
        const q = b.dataset.q;
        if (q === 'today') { st.from = st.to = t; }
        if (q === 'one') { st.from = st.to = pick; }
        if (q === 'all') { st.from = st.to = ''; }
        close(); if (q !== 'close') { paint(); onChange(); }
      });
    }

    paint();
  };
})();
