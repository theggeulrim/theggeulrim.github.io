// 더끌림 사내망 — 화면 틀(로그인·메뉴·화면 이동·공통 UI)
window.VIEWS = {};
window.UI = (() => {
  const C = window.CFG;

  // ── 작은 도구 ───────────────────────────────
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const won = n => (n == null || n === '' || isNaN(n)) ? '' : Number(n).toLocaleString('ko-KR') + '원';
  const md = d => d ? d.slice(5).replace('-', '/') : '';
  const dt = iso => { if (!iso) return ''; const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  const ICON = {
    home: 'M3 11l9-8 9 8M5 10v10h14V10', book: 'M4 4h11a3 3 0 013 3v13H7a3 3 0 01-3-3zM4 17a3 3 0 013-3h11',
    handshake: 'M3 12l4-4 5 3 5-3 4 4-9 7zM9 14l2 2M12 13l2 2', phone: 'M5 4h4l2 5-3 2a11 11 0 005 5l2-3 5 2v4a2 2 0 01-2 2A17 17 0 013 6a2 2 0 012-2',
    won: 'M4 6l3 12 5-10 5 10 3-12M3 11h18', recycle: 'M7 14l5-8 5 8M4 19h16M9 10l-3 4M15 10l3 4',
    box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10', clipboard: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 13l2 2 4-4',
    inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5', check: 'M5 12l4 4 10-10',
    clock: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    megaphone: 'M3 10v4h4l8 5V5L7 10zM18 9a4 4 0 010 6', file: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6',
    chat: 'M4 5h16v11H9l-5 4z', wallet: 'M3 7h18v12H3zM3 7l3-3h12M16 13h2',
    users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 100-6M22 21a6 6 0 00-5-6',
    shop: 'M4 9l2-5h12l2 5M4 9v11h16V9M4 9h16M9 20v-6h6v6', list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
    upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', menu: 'M4 6h16M4 12h16M4 18h16', plus: 'M12 5v14M5 12h14',
    x: 'M6 6l12 12M18 6L6 18', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11',
    link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1', bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0', clip: 'M20 11l-8 8a5 5 0 01-7-7l8-8a3 3 0 015 5l-8 8a1 1 0 01-2-2l7-7',
    target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01', medal: 'M8 3h8l-2 7H10zM12 10v4M12 14a4 4 0 100 8 4 4 0 000-8z', sparkles: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM5 15l.9 2.1L8 18l-2.1.9L5 21l-.9-2.1L2 18l2.1-.9z'
  };
  const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[n] || ICON.file}"/></svg>`;

  // 상태 → 색
  const TONE = { '개통': 'blue', '개통취소': 'gray', '진행': 'amber', '이행': 'green', '미이행': 'red',
    '확인 대기': 'amber', '일치': 'green', '불일치': 'red', '승인 대기': 'amber', '승인': 'green', '지급 완료': 'blue', '반려': 'red',
    '미수거': 'red', '수거': 'green', '반납 처리': 'blue', '정산 완료': 'green', '판매건 불일치': 'red', '보유': 'blue', '판매': 'gray', '이동 중': 'amber', '반품': 'red',
    '서명 대기': 'amber', '확인 완료': 'green', '차이 있음': 'red', '출근': 'green', '퇴근': 'gray', '게시': 'blue',
    '분석 대기': 'amber', '정상오비': 'green', '비정상오비': 'red' };
  const badge = s => s ? `<span class="badge ${TONE[s] || 'gray'}">${esc(s)}</span>` : '';

  // 알림
  function toast(msg, tone = '') {
    const t = document.createElement('div'); t.className = 'toast ' + tone; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.classList.add('on'), 10);
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); }, 2600);
  }

  // 오른쪽 서랍(모바일은 아래에서 올라옴)
  function drawer(title, html, { wide = false, onClose } = {}) {
    closeDrawer();
    const w = document.createElement('div'); w.id = 'drawer';
    w.innerHTML = `<div class="dim"></div><aside class="panel ${wide ? 'wide' : ''}">
      <header><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="닫기">${icon('x')}</button></header>
      <div class="panel-body">${html}</div></aside>`;
    document.body.appendChild(w);
    w._onClose = onClose;
    $('.dim', w).onclick = closeDrawer; $('[data-close]', w).onclick = closeDrawer;
    requestAnimationFrame(() => w.classList.add('on'));
    return $('.panel-body', w);
  }
  function closeDrawer() {
    const w = $('#drawer'); if (!w) return;
    if (w._onClose) w._onClose();
    w.remove();
    if (newVer) setTimeout(checkVer, 300); // 새 버전 대기 중이었으면 입력창 닫은 뒤 새로 열기
  }

  // ── 새 버전 자동 새로고침 ─────────────────────
  // 앱을 켜 둔 채 배포하면 옛 화면이 계속 돌기 때문에, 앱으로 돌아올 때 서버 index.html의 버전(?v=)을 대조해
  // 다르면 새로 연다. 입력 중(서랍이 열려 있거나 화면에서 칸을 고친 상태)이면 끝날 때까지 기다린다.
  const myVer = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').split('?v=')[1] || '';
  let newVer = '', dirty = false, lastChk = 0;
  document.addEventListener('input', e => { if (!e.target.closest('#drawer')) dirty = true; }, true);
  window.addEventListener('hashchange', () => { dirty = false; });
  async function checkVer() {
    if (!myVer) return;
    if (!newVer) {
      if (Date.now() - lastChk < 30000) return;
      lastChk = Date.now();
      try {
        const t = await (await fetch('index.html?chk=' + Date.now(), { cache: 'no-store' })).text();
        const v = (t.match(/app\.js\?v=([\w-]+)/) || [])[1];
        if (!v || v === myVer) return;
        newVer = v;
      } catch (e) { return; }
    }
    if ($('#drawer') || dirty) { toast('새 버전이 나왔습니다. 입력을 마치면 자동으로 새로 열립니다'); return; }
    location.reload();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVer(); });
  window.addEventListener('focus', checkVer);
  window.addEventListener('pageshow', e => { if (e.persisted) checkVer(); });
  function confirmBox(msg, okText = '확인') {
    return new Promise(res => {
      const b = drawer('확인', `<p class="confirm-msg">${esc(msg)}</p>
        <div class="row-btns"><button class="btn" data-no>취소</button><button class="btn primary" data-yes>${esc(okText)}</button></div>`);
      $('[data-no]', b).onclick = () => { closeDrawer(); res(false); };
      $('[data-yes]', b).onclick = () => { closeDrawer(); res(true); };
    });
  }

  // ── 화면 이동 ───────────────────────────────
  // 런칭 세트: 홈 + launch 표시된 메뉴만 노출(나머지는 숨김, config에서 launch:true 한 줄로 다시 켬)
  // adminLaunch 메뉴(관리 그룹)는 관리자에게만 보임 → 직원·점장에겐 숨긴 채 관리자가 셋업
  const onLaunch = m => m && (m.id === 'home' || m.launch || (m.adminLaunch && DB.me && (DB.me.role === 'admin' || DB.me.role === 'ceo')));
  const visibleMods = () => C.MODULES.filter(m => DB.canSee(m) && onLaunch(m));
  function route() {
    const [, id, sub] = (location.hash || '#/home').split('/');
    let mod = C.MODULES.find(m => m.id === id) || C.MODULES[0];
    if (!DB.canSee(mod) || !onLaunch(mod)) mod = C.MODULES[0];
    $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.id === mod.id));
    $$('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.id === mod.id));
    document.body.classList.remove('nav-open');
    $('#page-title').textContent = mod.title;
    const main = $('#view');
    main.innerHTML = '<div class="loading">불러오는 중…</div>';
    const fn = VIEWS[mod.view];
    if (!fn) { main.innerHTML = '<div class="empty">아직 만들지 않은 화면입니다</div>'; return; }
    Promise.resolve(fn(main, mod, sub)).catch(e => {
      console.error(e); main.innerHTML = `<div class="empty">화면을 여는 중 문제가 생겼습니다<br><small>${esc(e.message)}</small></div>`;
    });
  }
  const go = (id, sub) => { location.hash = '#/' + id + (sub ? '/' + sub : ''); };

  // ── 틀 그리기 ───────────────────────────────
  function shell() {
    const me = DB.me, mods = visibleMods();
    const groups = [];
    mods.forEach(m => { let g = groups.find(x => x.name === m.group); if (!g) groups.push(g = { name: m.group, items: [] }); g.items.push(m); });
    // 카테고리 순서: 관리자가 바꿔 저장한 순서(DB.menuOrder) 우선, 없으면 config 기본(GROUP_ORDER). '홈'(빈 이름)은 항상 맨 위
    const order = (DB.menuOrder && DB.menuOrder.length ? DB.menuOrder : C.GROUP_ORDER) || [];
    const gi = n => n === '' ? -1 : (order.indexOf(n) < 0 ? 900 + groups.findIndex(x => x.name === n) : order.indexOf(n));
    groups.sort((a, b) => gi(a.name) - gi(b.name));
    const store = DB.storeOf(me.store_id) || {};
    const tabs = ['home', 'crm', 'todo', DB.canApprove() ? 'approvals' : 'notice'].map(id => C.MODULES.find(m => m.id === id)).filter(m => m && DB.canSee(m));

    document.getElementById('app').innerHTML = `
      <aside class="side">
        <div class="brand"><b>더끌림</b> 사내망</div>
        <nav class="nav">${groups.map(g => `
          ${g.name ? `<div class="nav-group">${esc(g.name)}</div>` : ''}
          ${g.items.map(m => `<a href="#/${m.id}" data-id="${m.id}">${icon(m.icon)}<span>${esc(m.title)}</span><i class="cnt" data-cnt="${m.id}"></i></a>`).join('')}`).join('')}
          ${C.TOOLS.length ? `<div class="nav-group">바로가기</div>
          ${C.TOOLS.map(t => `<a href="${t.url}" target="_blank" rel="noopener">${icon('link')}<span>${esc(t.title)}</span></a>`).join('')}` : ''}
        </nav>
        <div class="side-foot">
          ${DB.mode === 'demo' ? `<div class="demo-box"><b>시험 모드</b> · 이 브라우저에만 저장
            <label>권한 바꿔 보기<select id="demo-user">${DB.members.map(u => `<option value="${u.uid}" ${u.uid === me.uid ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
            <div class="demo-links"><a href="#" id="demo-clear">예시 자료 지우기</a> · <a href="#" id="demo-reset">처음 상태로</a></div></div>` : ''}
          <div class="me"><div><b>${esc(me.name)}</b><small>${esc(C.ROLES[me.role].name)} · ${esc(store.name || '')}</small></div>
            <button class="icon-btn" id="logout" title="로그아웃" aria-label="로그아웃">${icon('out')}</button></div>
        </div>
      </aside>
      <div class="main">
        <header class="top"><button class="icon-btn only-m" id="nav-btn" aria-label="메뉴">${icon('menu')}</button>
          <h1 id="page-title"></h1>${DB.mode === 'demo' ? '<span class="badge amber only-m">시험 모드</span>' : ''}
          <a class="icon-btn bell" href="#/todo" title="내 담당 할 일" aria-label="내 담당 할 일">${icon('bell', 20)}<i id="bell-n" style="display:none"></i></a></header>
        <main id="view"></main>
      </div>
      <nav class="tabbar">${tabs.map(m => `<a href="#/${m.id}" data-id="${m.id}">${icon(m.icon, 20)}<span>${esc(m.title)}</span></a>`).join('')}
        <a href="#" id="tab-more">${icon('menu', 20)}<span>전체 메뉴</span></a></nav>
      <div class="nav-dim" id="nav-dim"></div>`;

    $('#nav-btn').onclick = () => document.body.classList.add('nav-open');
    $('#tab-more').onclick = e => { e.preventDefault(); document.body.classList.add('nav-open'); };
    $('#nav-dim').onclick = () => document.body.classList.remove('nav-open');
    $('#logout').onclick = () => DB.logout();
    if (DB.mode === 'demo') {
      $('#demo-user').onchange = e => { DB.switchUser(e.target.value); shell(); route(); };
      $('#demo-clear').onclick = async e => { e.preventDefault(); if (await confirmBox('예시로 넣어 둔 판매건·약속·공지 등을 지웁니다. 직접 입력한 것은 남습니다.', '지우기')) { DB.clearSamples(); route(); refreshCounts(); } };
      $('#demo-reset').onclick = async e => { e.preventDefault(); if (await confirmBox('이 브라우저의 시험 자료를 모두 지우고 처음 상태로 돌립니다.', '처음 상태로')) DB.resetDemo(); };
    }
    refreshCounts();
    VIEWS._notifyDue && VIEWS._notifyDue();
  }

  // 메뉴 옆 숫자: 승인 대기, 안 읽은 공지
  async function refreshCounts() {
    try {
      const set = (id, n) => { const el = $(`[data-cnt="${id}"]`); if (el) { el.textContent = n || ''; el.style.display = n ? '' : 'none'; } };
      const due = (await VIEWS._myDue()).length; set('todo', due);
      const bn = $('#bell-n'); if (bn) { bn.textContent = due; bn.style.display = due ? '' : 'none'; }
      if (DB.canApprove()) set('approvals', (await VIEWS._pending()).length);
      const read = await DB.myReads();
      for (const k of ['notice', 'policyboard']) set(k, (await DB.list(k)).filter(r => !read.has(r.id)).length);
      // 비밀 제보함(앱 불편 신고·마음의 편지): 열람 권한자에게만 안 읽은 글 수 표시
      for (const m of C.MODULES.filter(x => x.secret && DB.canSee(x) && DB.canReadSecret(x)))
        set(m.id, (await DB.list(m.kind)).filter(r => !read.has(r.id)).length);
    } catch (e) { console.warn(e); }
  }

  // ── 로그인 ───────────────────────────────
  function loginScreen(msg = '') {
    document.getElementById('app').innerHTML = `
      <div class="login"><form class="login-card" id="login-form">
        <h2><b>더끌림</b> 사내망</h2><p>온라인팀 실적관리와 같은 아이디로 들어옵니다</p>
        <label>아이디<input name="id" autocomplete="username" required></label>
        <label>비밀번호<input name="pw" type="password" autocomplete="current-password" required></label>
        <div class="err">${esc(msg)}</div>
        <button class="btn primary big">로그인</button>
        <button type="button" class="btn ghost" id="to-create">계정 만들기(처음 오신 분)</button>
      </form></div>`;
    $('#to-create').onclick = () => createScreen();
    $('#login-form').onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      f.querySelector('button').disabled = true;
      const r = await DB.login(f.id.value, f.pw.value);
      if (r.ok) start();
      else if (r.inactive) inactiveScreen();
      else if (r.notMember) signupScreen(r.email);
      else loginScreen(r.error || '로그인하지 못했습니다');
    };
  }

  // 새 계정 만들기 — 로그인 계정이 아예 없는 직원: 아이디·비번·이름·매장·가입코드를 넣으면 '판매사'로 바로 시작
  function createScreen(msg = '', v = {}) {
    const opts = C.STORES.map(s => `<option value="${s.id}"${v.store === s.id ? ' selected' : ''}>${esc(s.region)} · ${esc(s.name)}</option>`).join('');
    document.getElementById('app').innerHTML = `
      <div class="login"><form class="login-card" id="create-form">
        <h2><b>더끌림</b> 사내망 계정 만들기</h2>
        <p>처음 쓰시는 분만 하세요. 이미 실적관리 아이디가 있으면 '로그인'으로 들어오세요.<br>권한(점장·팀장 등)은 관리자가 나중에 올려 드립니다.</p>
        <label>쓸 아이디<input name="id" autocomplete="username" required placeholder="영문·숫자로 짧게" value="${esc(v.id || '')}"></label>
        <label>비밀번호<input name="pw" type="password" autocomplete="new-password" required placeholder="6자 이상"></label>
        <label>이름<input name="name" autocomplete="name" required placeholder="실명을 입력하세요" value="${esc(v.name || '')}"></label>
        <label>휴대폰 번호<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" required placeholder="010-0000-0000" value="${esc(v.phone || '')}"></label>
        <label>근무 매장<select name="store" required>${opts}</select></label>
        <label>가입 코드<input name="code" required placeholder="관리자에게 받은 코드" value="${esc(v.code || '')}"></label>
        <div class="err">${esc(msg)}</div>
        <button class="btn primary big">계정 만들고 시작</button>
        <button type="button" class="btn ghost" id="create-back">이미 계정이 있어요(로그인)</button>
      </form></div>`;
    $('#create-back').onclick = () => loginScreen();
    $('#create-form').onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      f.querySelector('button').disabled = true;
      const r = await DB.signUp(f.id.value, f.pw.value, f.name.value, f.store.value, f.code.value, f.phone.value);
      if (r.ok) start();
      else createScreen(r.error || '계정을 만들지 못했습니다', { id: f.id.value, name: f.name.value, phone: f.phone.value, store: f.store.value, code: f.code.value });
    };
  }

  // 로그인은 됐지만 사내망에 아직 등록이 안 된 직원 → 이름·매장·가입코드를 넣으면 '판매사'로 바로 사용
  function signupScreen(email = '', msg = '') {
    const opts = C.STORES.map(s => `<option value="${s.id}">${esc(s.region)} · ${esc(s.name)}</option>`).join('');
    document.getElementById('app').innerHTML = `
      <div class="login"><form class="login-card" id="signup-form">
        <h2><b>더끌림</b> 사내망 가입</h2>
        <p>처음이시네요. 이름·휴대폰 번호·근무 매장·가입 코드만 넣으면 바로 쓸 수 있습니다.<br>권한(점장·팀장 등)은 관리자가 나중에 올려 드립니다.</p>
        <label>이름<input name="name" autocomplete="name" required placeholder="실명을 입력하세요"></label>
        <label>휴대폰 번호<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" required placeholder="010-0000-0000"></label>
        <label>근무 매장<select name="store" required>${opts}</select></label>
        <label>가입 코드<input name="code" required placeholder="관리자에게 받은 코드"></label>
        <div class="err">${esc(msg)}</div>
        <button class="btn primary big">판매사로 가입하고 시작</button>
        <button type="button" class="btn ghost" id="signup-back">다른 아이디로 로그인</button>
      </form></div>`;
    $('#signup-back').onclick = () => DB.logout();
    $('#signup-form').onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      f.querySelector('button').disabled = true;
      const r = await DB.selfRegister(f.name.value, f.store.value, f.code.value, f.phone.value);
      if (r.ok) start();
      else signupScreen(email, r.error || '가입하지 못했습니다');
    };
  }

  // 퇴사 처리된 계정으로 로그인한 경우 → 데이터는 못 보고 안내만
  function inactiveScreen() {
    document.getElementById('app').innerHTML = `
      <div class="login"><div class="login-card">
        <h2><b>더끌림</b> 사내망</h2>
        <p>퇴사 처리된 계정입니다.<br>다시 근무하게 되셨다면 관리자에게 복직 처리를 요청해 주세요.</p>
        <button type="button" class="btn primary big" id="inactive-out">다른 아이디로 로그인</button>
      </div></div>`;
    $('#inactive-out').onclick = () => DB.logout();
  }

  async function start() {
    const r = await DB.init();
    if (r.needLogin) return loginScreen();
    if (r.inactive) return inactiveScreen();
    if (r.notMember) return signupScreen(r.email);
    if (r.error) return loginScreen(r.error);
    shell(); route();
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

  return { esc, $, $$, won, md, dt, icon, badge, toast, drawer, closeDrawer, confirmBox, go, route, refreshCounts, start };
})();
