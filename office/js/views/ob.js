// OB방(아웃바운드) — 녹취 또는 익시오 캡처 등록 → AI 1차 판정(정상오비·비정상오비) → 일 5건·성공건 집계
(() => {
  const C = window.CFG;
  const { esc, $, $$, md, icon, badge, toast, drawer, closeDrawer, confirmBox } = UI;
  const mod = () => DB.modOf('ob');

  // 영업 상담으로 볼 수 있는 낱말(실질 상담 내용 1차 확인용)
  const KW = ['요금','기기','단말','휴대폰','폰','스마트폰','갤럭시','아이폰','번호이동','기변','기기변경','신규','가입','개통',
    '혜택','할인','지원금','공시','선택약정','약정','결합','부가','보험','사은','단가','출고','상담','안내','방문','재통화','견적','비교','상품'];

  // ── 익시오 캡처 글자 읽기(기기 안에서, 무료) ─────────────
  // tesseract.js를 처음 쓸 때만 불러옴(한글 글자 자료는 브라우저가 기억해 두 번째부터 빠름)
  const MIN_SEC = 60; // 통화 인정 최소 시간(초). 바꾸려면 이 숫자만 고침
  let tessP = null;
  const loadTess = () => tessP || (tessP = new Promise((res, rej) => {
    if (window.Tesseract) return res(window.Tesseract);
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    sc.onload = () => res(window.Tesseract); sc.onerror = () => { tessP = null; rej(new Error('글자 인식 도구를 불러오지 못함(인터넷 확인)')); };
    document.head.appendChild(sc);
  }));
  // 어두운 화면 캡처는 뒤집고, 작은 캡처는 키워서 인식률을 올림
  async function prep(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('이미지를 열 수 없음')); i.src = url; });
      const k = img.width < 1000 ? 2 : 1;
      const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
      const px = g.getImageData(0, 0, c.width, c.height), a = px.data;
      let sum = 0; for (let i = 0; i < a.length; i += 4) sum += a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11;
      const dark = sum / (a.length / 4) < 120;
      for (let i = 0; i < a.length; i += 4) { let y = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11; if (dark) y = 255 - y; a[i] = a[i + 1] = a[i + 2] = y; }
      g.putImageData(px, 0, 0);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  // 읽은 글자에서 번호·날짜·통화시간 뽑기
  function parseCap(text) {
    const t = text.replace(/[ \t]+/g, ' ');
    const phones = [...new Set((t.match(/0\s?1\s?[016789][\s.\-]?\d{3,4}[\s.\-]?\d{4}/g) || []).map(x => x.replace(/\D/g, '')))];
    const durs = [];
    t.replace(/(\d{1,3})\s?시간\s?(\d{1,2})\s?분(?:\s?(\d{1,2})\s?초)?/g, (_, h, m, s2) => { durs.push(h * 3600 + m * 60 + (+s2 || 0)); });
    t.replace(/(\d{1,3})\s?분\s?(\d{1,2})\s?(?:[초조%X]|$)/gm, (_, m, s2) => { durs.push(m * 60 + +s2); });
    t.replace(/(?<![\d:])(\d{1,3})\s?분(?!\s?\d)/g, (_, m) => { durs.push(m * 60); });
    t.replace(/(?<![\d분])(\d{1,2})\s?초/g, (_, s2) => { durs.push(+s2); });
    t.replace(/통화\s?(?:시간)?\s?:?\s?(\d{1,2}):(\d{2})(?::(\d{2}))?/g, (_, a1, b, c2) => { durs.push(c2 ? a1 * 3600 + b * 60 + +c2 : a1 * 60 + +b); });
    const dates = [];
    const y0 = new Date().getFullYear();
    const pad = n => String(n).padStart(2, '0');
    t.replace(/(20\d{2})\s?[.\-/년]\s?(\d{1,2})\s?[.\-/월]\s?(\d{1,2})/g, (_, y, m, d) => { dates.push(`${y}-${pad(m)}-${pad(d)}`); });
    t.replace(/(?<![\d.])(\d{1,2})\s?\.\s?(\d{1,2})\s?\.?\s?[\(（]/g, (_, m, d) => { dates.push(`${y0}-${pad(m)}-${pad(d)}`); });
    t.replace(/(?<!\d)(\d{1,2})\s?월\s?(\d{1,2})\s?일/g, (_, m, d) => { dates.push(`${y0}-${pad(m)}-${pad(d)}`); });
    const rel = /오늘/.test(t) ? 0 : /어제/.test(t) ? -1 : null;
    return { phones, durs, dates: [...new Set(dates)].filter(d => +d.slice(5, 7) <= 12), rel };
  }
  // 글자 읽기 일꾼 2개(전체 화면용·한 줄용)를 한 번만 만들어 재사용
  let wkP = null;
  const workers = () => wkP || (wkP = (async () => {
    const T = await loadTess();
    const a = await T.createWorker('kor+eng'), b = await T.createWorker('kor+eng');
    await b.setParameters({ tessedit_pageseg_mode: '7' });
    return [a, b];
  })().catch(e => { wkP = null; throw e; }));
  // 한 줄만 잘라 3배로 키움(otsu=true면 흑백 두 색으로 정리)
  function cropLine(cv, bb, otsu) {
    const x0 = Math.max(0, bb.x0 - 12), y0 = Math.max(0, bb.y0 - 14);
    const w = Math.min(cv.width, bb.x1 + 60) - x0, h = Math.min(cv.height, bb.y1 + 14) - y0, k = 3;
    const c = document.createElement('canvas'); c.width = w * k; c.height = h * k;
    const g = c.getContext('2d'); g.drawImage(cv, x0, y0, w, h, 0, 0, c.width, c.height);
    if (otsu) {
      const px = g.getImageData(0, 0, c.width, c.height), a = px.data, hist = new Array(256).fill(0), tot = a.length / 4;
      for (let i = 0; i < a.length; i += 4) hist[a[i] | 0]++;
      let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
      let sB = 0, wB = 0, best = 0, th = 128;
      for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += i * hist[i]; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; th = i; } }
      for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = a[i] > th ? 255 : 0;
      g.putImageData(px, 0, 0);
    }
    return c;
  }
  VIEWS._obOcr = async file => {
    const at = new Date().toISOString();
    try {
      const [wa, w7] = await workers();
      const cv = await prep(file);
      const r = await wa.recognize(cv);
      let text = (r.data.text || '').trim();
      // 익시오 '발신/수신 전화 | 1분 4초' 줄과 그 위 날짜 줄은 글씨가 흐려서 한 번 더 크게 읽음
      const lines = r.data.lines || [], extra = [];
      lines.forEach((l, i) => {
        if (/전화|발신|수신/.test(l.text)) { extra.push(l); if (lines[i - 1]) extra.push(lines[i - 1]); }
      });
      for (const l of extra.slice(0, 4)) {
        for (const [w, otsu] of [[w7, false], [wa, true], [w7, true]]) {
          try { text += '\n' + ((await w.recognize(cropLine(cv, l.bbox, otsu))).data.text || '').trim(); } catch (e) { /* 다시 읽기 실패는 무시 */ }
        }
      }
      return { at, text: text.slice(0, 4000), ...parseCap(text) };
    } catch (e) { return { at, error: e.message }; }
  };

  // ── AI 1차 판정(규칙 기반) ─────────────────────
  // 녹취: 파일 첨부 확인(음성 분석은 서버 연동 후). 익시오 캡처: 읽은 글자로 번호·날짜·통화시간·상담내용 자동 대조
  // 하나라도 어긋나면 비정상오비, 어긋난 건 없는데 캡처에서 못 읽은 항목이 있으면 '분석 대기'(팀장 확인)
  const fmtSec = n => n >= 60 ? `${Math.floor(n / 60)}분${n % 60 ? ` ${n % 60}초` : ""}` : `${n}초`;
  function analyze(r, list) {
    const d = r.data || {}, reasons = [];
    let ok = true, unsure = false;
    const ph = (d.phone || '').replace(/[^0-9]/g, '');
    if (!d.rec && !d.cap) { ok = false; reasons.push('녹취 파일·익시오 캡처 둘 다 없음 (하나는 필수)'); }
    if (d.rec) reasons.push('상담 녹취 파일 첨부 확인');
    if (d.cap) {
      const o = d.cap_ocr;
      if (!o || o.error || !(o.text || '').replace(/\s/g, '').length) {
        unsure = true; reasons.push(`익시오 캡처 글자를 읽지 못함${o && o.error ? ` (${o.error})` : ''} — 팀장 확인 필요`);
      } else {
        // 번호
        if (o.phones.length) {
          if (ph && o.phones.includes(ph)) reasons.push('캡처 번호와 입력한 고객 번호 일치');
          else { ok = false; reasons.push(`캡처 번호(${o.phones.map(x => x.replace(/(\d{3})(\d{3,4})(\d{4})/, '$1-$2-$3')).join(', ')})와 입력한 번호가 다름`); }
        } else if (d.cust && o.text.replace(/\s/g, '').includes(d.cust.replace(/\s/g, ''))) reasons.push('캡처에 고객명(저장된 연락처) 확인');
        else { unsure = true; reasons.push('캡처에서 전화번호를 찾지 못함 — 팀장 확인 필요'); }
        // 날짜
        const base = (r.created_at || new Date().toISOString()).slice(0, 10);
        const relD = o.rel == null ? null : DB.addDays(base, o.rel);
        if (o.dates.length || relD) {
          if (o.dates.includes(r.ref_date) || relD === r.ref_date) reasons.push('캡처 통화 날짜와 통화일 일치');
          else { ok = false; reasons.push(`캡처 날짜(${[...o.dates, ...(relD ? [relD] : [])].join(', ')})와 통화일(${r.ref_date})이 다름`); }
        } else { unsure = true; reasons.push('캡처에서 통화 날짜를 찾지 못함 — 팀장 확인 필요'); }
        // 통화 시간
        if (o.durs.length) {
          const mx = Math.max(...o.durs);
          if (mx >= MIN_SEC) reasons.push(`통화 시간 ${fmtSec(mx)} (기준 ${fmtSec(MIN_SEC)} 이상)`);
          else { ok = false; reasons.push(`통화 시간 ${fmtSec(mx)} — 기준 ${fmtSec(MIN_SEC)} 미만`); }
        } else { unsure = true; reasons.push('캡처에서 통화 시간을 찾지 못함 — 팀장 확인 필요'); }
        // 익시오 통화 요약에 영업 낱말이 있으면 근거로 표시
        const capHit = KW.filter(k => o.text.includes(k));
        if (capHit.length) reasons.push(`캡처 통화 요약에 영업 내용 확인 (${capHit.slice(0, 4).join('·')})`);
      }
    }
    const txt = (d.summary || '').trim();
    const hit = KW.some(k => txt.includes(k));
    if (txt.length < 15 || !hit) { ok = false; reasons.push('실질 영업 상담 내용 확인 불가 — 상담 내용을 구체적으로 적어 주세요'); }
    else reasons.push('상품 안내·영업 상담 내용 확인');
    if (ph) {
      const dup = (list || []).find(x => x.id !== r.id && x.owner === r.owner && x.status === '정상오비'
        && (x.data.phone || '').replace(/[^0-9]/g, '') === ph
        && (x.ref_date || '').slice(0, 7) === (r.ref_date || '').slice(0, 7)
        && (x.created_at || '') < (r.created_at || ''));
      if (dup) { ok = false; reasons.push('동일 고객 중복 활동 — 이번 달 같은 번호로 이미 인정된 건이 있습니다'); }
    }
    const verdict = !ok ? '비정상오비' : unsure ? '분석 대기' : '정상오비';
    return { at: new Date().toISOString(), by: 'AI(규칙 기반)', verdict, reasons, engine: 'rule' };
  }

  async function runAnalyze(r) {
    const list = await DB.list('ob');
    const ai = analyze(r, list);
    const next = { ...r, status: ai.verdict, data: { ...r.data, ai } };
    await DB.save('ob', next);
    return next;
  }

  const afterSave = async saved => {
    try { const a = await runAnalyze(saved); toast('AI 판정: ' + a.status, a.status === '정상오비' ? 'ok' : a.status === '분석 대기' ? '' : 'bad'); }
    catch (e) { toast('AI 판정 중 문제: ' + e.message, 'bad'); }
    UI.route(); UI.refreshCounts();
  };

  // ── 상세 ───────────────────────────────────
  async function detail(id) {
    const r = await DB.get(id);
    if (!r) { toast('볼 수 없거나 지워진 기록입니다', 'bad'); return; }
    DB.log('열람', 'ob', id);
    const d = r.data || {}, ai = d.ai;
    const recU = await DB.fileUrl(d.rec);
    const capU = await DB.fileUrl(d.cap);
    const canAI = DB.canApprove() || r.owner === DB.me.uid;
    const canOv = DB.canApprove();
    const saleU = d.sale ? `#/crm/${d.sale}` : '';
    const box = drawer('OB 상세', `
      <div class="detail-head">${badge(r.status)} <b>${esc(d.cust || '(고객명 없음)')} · ${esc(d.phone || '')}</b>
        <small>${esc(DB.memberName(r.owner))} · ${esc((DB.storeOf(r.store_id) || {}).name || '')} · 통화일 ${esc(r.ref_date || '')}</small></div>
      <div class="ob-ai ${ai ? (ai.verdict === '정상오비' ? 'ok' : ai.verdict === '분석 대기' ? 'wait' : 'bad') : 'wait'}">
        <h4>${icon('sparkles', 16)} AI 판정 ${ai ? badge(ai.verdict) : '<span class="badge amber">분석 대기</span>'}</h4>
        ${ai ? `<ul class="ob-reasons">${ai.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          <small class="muted">${esc(ai.by)} · ${esc((ai.at || '').slice(0, 16).replace('T', ' '))}</small>` : '<p class="muted">아직 분석하지 않았습니다.</p>'}
        <p class="muted ob-note">※ 익시오 캡처는 번호·통화 날짜·통화 시간(${fmtSec(MIN_SEC)} 이상)을 자동으로 읽어 대조합니다. 캡처에서 못 읽은 항목이 있으면 '분석 대기'로 두고 팀장이 확인합니다. 녹취는 파일 첨부만 확인하며(음성 분석은 서버 연동 후), 최종 인정은 팀장·관리자가 확인합니다.</p>
        <div class="ob-acts">${canAI ? `<button class="btn sm" data-ai>AI 다시 분석</button>` : ''}
          ${canOv ? ['정상오비', '비정상오비'].filter(s => s !== r.status).map(s => `<button class="btn sm" data-ov="${s}">${esc(s)}(으)로 수동 변경</button>`).join('') : ''}</div>
      </div>
      <dl class="kvs">
        <div class="kv"><dt>실적 성공건</dt><dd>${d.success ? '<span class="badge green">성공</span>' : '<span class="muted">아니오</span>'}</dd></div>
        ${d.sale ? `<div class="kv wide"><dt>연결 판매건</dt><dd><a href="${saleU}">판매건 보기 ›</a></dd></div>` : ''}
        <div class="kv wide"><dt>상담 내용</dt><dd>${d.summary ? `<div class="pre">${esc(d.summary)}</div>` : '<span class="muted">—</span>'}</dd></div>
        <div class="kv wide"><dt>상담 녹취</dt><dd>${recU ? `<audio controls src="${recU}"></audio>` : (d.rec ? `${icon('clip', 14)} ${esc(d.rec.name)} <small class="muted">(시험 모드: 파일은 보관 안 함)</small>` : `<span class="muted">없음${d.cap ? ' (익시오 캡처로 대체)' : ''}</span>`)}</dd></div>
        ${d.cap ? `<div class="kv wide"><dt>익시오 캡처</dt><dd>${capU ? `<a href="${capU}" target="_blank"><img class="thumb" src="${capU}" alt="익시오 캡처"></a>` : `${icon('clip', 14)} ${esc(d.cap.name)} <small class="muted">(시험 모드: 큰 파일은 보관 안 함)</small>`}
          ${d.cap_ocr && !d.cap_ocr.error ? `<div class="cap-read"><span>읽은 번호 <b>${esc(d.cap_ocr.phones.join(', ') || '없음')}</b></span><span>날짜 <b>${esc(d.cap_ocr.dates.join(', ') || (d.cap_ocr.rel === 0 ? '오늘' : d.cap_ocr.rel === -1 ? '어제' : '없음'))}</b></span><span>통화 시간 <b>${d.cap_ocr.durs.length ? fmtSec(Math.max(...d.cap_ocr.durs)) : '없음'}</b></span></div>
          <details class="cap-txt"><summary>캡처에서 읽은 글자 전체</summary><div class="pre">${esc(d.cap_ocr.text)}</div></details>` : ''}</dd></div>` : ''}
        ${d.memo ? `<div class="kv wide"><dt>메모</dt><dd><div class="pre">${esc(d.memo)}</div></dd></div>` : ''}
      </dl>
      <section class="hist"><h4>처리 이력</h4>${(r.history || []).map(h => `<div>${esc((h.at || '').slice(0, 16).replace('T', ' '))} · ${esc(DB.memberName(h.by))} · ${esc(h.act)}${h.status ? ' → ' + esc(h.status) : ''}${h.comment ? ` <span class="muted">"${esc(h.comment)}"</span>` : ''}</div>`).join('')}</section>
      <div class="row-btns">${(r.owner === DB.me.uid || DB.canApprove()) ? `<button class="btn" data-edit>수정</button>` : ''}${(r.owner === DB.me.uid || DB.isFull()) ? `<button class="btn danger" data-del>삭제</button>` : ''}</div>
    `, { wide: true });

    const aiBtn = $('[data-ai]', box);
    if (aiBtn) aiBtn.onclick = async () => { aiBtn.disabled = true; aiBtn.textContent = '분석 중…';
      const n = await runAnalyze(r); toast('AI 판정: ' + n.status, n.status === '정상오비' ? 'ok' : n.status === '분석 대기' ? '' : 'bad'); detail(id); UI.refreshCounts(); };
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
    const [rows, perf, leaves] = await Promise.all([DB.list('ob'), DB.perf(ym), DB.list('leave').catch(() => [])]);
    // 이번 달 1일 ~ 오늘(근무일 판정용). 근무표 휴무(반차 제외)인 날은 목표에서 뺌
    const monthDays = []; for (let d = ym + '-01'; d <= t; d = DB.addDays(d, 1)) monthDays.push(d);
    const offSet = {}; (leaves || []).forEach(r => { if ((r.ref_date || '').slice(0, 7) !== ym) return;
      if (String(r.data?.cat || '').includes('반차')) return;
      const u = r.data?.uid || r.owner; (offSet[u] = offSet[u] || new Set()).add(r.ref_date); });
    const workDays = uid => monthDays.filter(d => !(offSet[uid] && offSet[uid].has(d)));
    const mineP = perf.find(p => p.uid === me.uid) || { days: {}, obOk: 0, obSuccess: 0, obTotal: 0, obBad: 0 };
    const td = mineP.days[t] || { t: 0, ok: 0 };
    const shortT = Math.max(0, 5 - td.ok);
    const succ = mineP.obSuccess || 0;
    const tiers = [3, 5, 10], reached = tiers.filter(n => succ >= n), nextTier = tiers.find(n => succ < n);

    // 성공 랭킹(전 직원, 이번 달) — 건수만
    const rank = [...perf].sort((a, b) => (b.obSuccess - a.obSuccess) || (b.obOk - a.obOk)).filter(p => p.obTotal > 0 || p.obSuccess > 0);
    const rmax = rank.length ? Math.max(1, rank[0].obSuccess, rank[0].obOk) : 1;
    const rankCard = `<div class="card"><h3>${icon('medal', 16)} 오비 우수 사원 랭킹 <small class="muted">이번 달 성공건</small></h3>
      ${rank.length ? rank.slice(0, 8).map((p, i) => `<div class="bar-row"><span class="br-nm"><span class="rk r${i + 1}">${i + 1}</span><span class="t">${esc(p.name)}</span></span>
        <div class="bar"><i style="width:${p.obSuccess / rmax * 100}%"></i></div><b>${p.obSuccess}</b></div>`).join('')
        + '<small class="muted">막대: 성공건 · 성공건 뒤 숫자가 이번 달 누적</small>' : '<p class="muted">아직 성공건이 없습니다</p>'}</div>`;

    // 전 직원 일 5건 현황(팀장 이상) — 등록/인정/성공/부족분(일 5건 기준, 활동한 날 기준)
    let teamCard = '';
    if (DB.canApprove()) { // 팀장 이상만(12/1 점장 제외)
      const team = [...perf].filter(p => p.obTotal > 0 || p.region === me.region || DB.seesAll())
        .sort((a, b) => b.obOk - a.obOk);
      // 근무일마다 (5 − 인정) 합산 — 등록 0건인 날도 5건 부족으로 셈
      const shortOf = p => workDays(p.uid).reduce((a, d) => a + Math.max(0, 5 - ((p.days || {})[d]?.ok || 0)), 0);
      teamCard = `<div class="card wide-card"><h3>${icon('target', 16)} 전 직원 일 5건 현황 <small class="muted">이번 달</small></h3>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th><th>매장</th><th>등록</th><th>인정</th><th>성공</th><th>부족분</th></tr></thead>
        <tbody>${team.map(p => { const s = shortOf(p);
          return `<tr><td data-l="이름">${esc(p.name)}</td><td data-l="매장">${esc((DB.storeOf(p.store_id) || {}).name || '')}</td><td data-l="등록">${p.obTotal}</td>
            <td data-l="인정"><b>${p.obOk}</b></td><td data-l="성공">${p.obSuccess ? `<span class="badge green">${p.obSuccess}</span>` : 0}</td>
            <td data-l="부족분">${s ? `<span class="badge red">${s}건</span>` : '<span class="badge green">충족</span>'}</td></tr>`; }).join('')
          || '<tr><td colspan="6" class="empty">자료 없음</td></tr>'}</tbody></table></div>
        <small class="muted">부족분 = 이번 달 1일부터 오늘까지 근무일마다 (5 − 인정 건수)를 더한 값(등록 0건인 날은 5건) · 근무표 휴무일(반차 제외)은 뺌 · 월말 정산 차감 참고용</small></div>`;
    }

    // 내 일자별 현황(이번 달)
    // 등록 없는 근무일도 0건·5건 미달로 보이게 근무일 전체 + 휴무일에 등록한 날
    const myKeys = new Set([...workDays(me.uid), ...Object.keys(mineP.days || {}).filter(d => d.slice(0, 7) === ym)]);
    const myDays = [...myKeys].map(d => [d, (mineP.days || {})[d] || { t: 0, ok: 0 }]).sort((a, b) => b[0].localeCompare(a[0]));
    const myDayCard = `<div class="card wide-card"><h3>${icon('calendar', 16)} 내 일자별 OB 현황 <small class="muted">이번 달</small></h3>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>등록</th><th>인정(정상오비)</th><th>미달</th></tr></thead>
      <tbody>${myDays.length ? myDays.map(([dkey, v]) => { const s = Math.max(0, 5 - v.ok);
        return `<tr><td data-l="날짜">${esc(md(dkey))}</td><td data-l="등록">${v.t}</td><td data-l="인정">${`<b>${v.ok}</b>`}</td><td data-l="미달">${s ? `<span class="badge red">${s}건 미달</span>` : '<span class="badge green">충족</span>'}</td></tr>`; }).join('')
        : '<tr><td colspan="4" class="empty">이번 달 등록한 OB가 없습니다</td></tr>'}</tbody></table></div></div>`;

    // OB 목록
    const showOwner = me.role !== 'staff';
    const listRows = rows.map(r => { const d = r.data || {};
      return `<tr data-id="${r.id}"><td data-l="통화일">${esc(md(r.ref_date))}</td><td data-l="고객">${esc(d.cust || '')}</td>
        <td data-l="전화">${esc(d.phone || '')}</td>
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

      <div class="card wide-card"><h3>OB 목록 <small class="muted">${showOwner ? (DB.seesAll() ? '전 매장' : '내 지역') : '내 건'}</small></h3>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>통화일</th><th>고객</th><th>전화</th><th>성공</th>${showOwner ? '<th>담당</th>' : ''}<th>상태</th></tr></thead>
        <tbody id="ob-body">${listRows || `<tr><td colspan="${showOwner ? 6 : 5}" class="empty">등록된 OB가 없습니다</td></tr>`}</tbody></table></div></div>`;

    const nb = $('#ob-new', el); if (nb) nb.onclick = () => VIEWS._openForm(mod(), null, {}, afterSave);
    $$('#ob-body tr[data-id]', el).forEach(tr => tr.onclick = () => detail(tr.dataset.id));
    if (sub) detail(sub);
  };

  VIEWS._obAnalyze = runAnalyze;
})();
