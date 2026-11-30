// 관리 화면: 직원·권한(메뉴별 켜고 끄기) · 매장·IP · 활동 기록 · 수수료·급여 · 카톡 명령어 · 전산 자료 올리기
(() => {
  const C = window.CFG;
  const { esc, $, $$, won, dt, icon, toast, drawer, closeDrawer } = UI;
  const storeOpts = sel => C.REGIONS.map(g => `<optgroup label="${g}">${DB.stores.filter(s => s.region === g).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>`).join('');

  // ── 직원·권한 ─────────────────────────────
  VIEWS.people = async (el) => {
    const tab = VIEWS.people.tab || 'people';
    el.innerHTML = `<div class="tabs"><button data-t="people" class="${tab === 'people' ? 'on' : ''}">직원</button><button data-t="perm" class="${tab === 'perm' ? 'on' : ''}">메뉴별 권한</button></div><div id="p-body"></div>`;
    $$('.tabs button', el).forEach(b => b.onclick = () => { VIEWS.people.tab = b.dataset.t; UI.route(); });
    const body = $('#p-body', el);
    if (tab === 'perm') return permView(body);

    body.innerHTML = `<div class="view-head"><p class="hint">권한: 관리자(전체) · 점장·팀장(내 지역 열람·승인) · 판매사(내 건만).
      ${DB.mode === 'server' ? '새 직원 계정은 온라인팀 실적관리의 직원 계정과 같이 쓰므로, 계정을 만든 뒤 여기서 사내망 권한·매장을 정합니다.' : ''}</p>
      ${DB.mode === 'demo' ? `<button class="btn primary" id="p-new">${icon('plus', 16)} 직원 추가</button>` : ''}</div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th><th>권한</th><th>지역</th><th>매장</th><th>상태</th></tr></thead><tbody>
      ${DB.members.map(m => `<tr data-u="${m.uid}"><td data-l="이름"><b>${esc(m.name)}</b></td><td data-l="권한">${esc(C.ROLES[m.role].name)}</td>
        <td data-l="지역">${esc(DB.regionOf(m.store_id))}</td><td data-l="매장">${esc((DB.storeOf(m.store_id) || {}).name || '')}</td>
        <td data-l="상태">${m.active === false ? '<span class="badge gray">퇴사</span>' : '<span class="badge green">근무</span>'}</td></tr>`).join('')}</tbody></table></div>`;
    $$('tr[data-u]', body).forEach(tr => tr.onclick = () => editMember(DB.members.find(m => m.uid === tr.dataset.u)));
    const nb = $('#p-new', body); if (nb) nb.onclick = () => editMember(null);
  };
  function editMember(m) {
    const x = m || { name: '', role: 'staff', store_id: 's01', active: true };
    const box = drawer(m ? '직원 정보' : '직원 추가', `<form class="form" id="m-form"><div class="grid">
      <label class="fld"><span>이름</span><input name="name" required value="${esc(x.name)}"></label>
      <label class="fld"><span>권한</span><select name="role">${Object.entries(C.ROLES).map(([k, v]) => `<option value="${k}" ${k === x.role ? 'selected' : ''}>${v.name} — ${v.desc}</option>`).join('')}</select></label>
      <label class="fld"><span>매장</span><select name="store_id">${storeOpts(x.store_id)}</select></label>
      <label class="fld"><span>연락처</span><input name="phone" value="${esc(x.phone || '')}"></label>
      <label class="fld check"><input type="checkbox" name="active" ${x.active !== false ? 'checked' : ''}> 근무 중</label></div>
      <div class="row-btns"><button type="button" class="btn" data-x>취소</button><button class="btn primary">저장</button></div></form>`);
    $('[data-x]', box).onclick = closeDrawer;
    $('#m-form', box).onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      await DB.saveMember({ ...x, name: f.name.value.trim(), role: f.role.value, store_id: f.store_id.value, phone: f.phone.value.trim(), active: f.active.checked });
      closeDrawer(); toast('저장했습니다', 'ok'); UI.route();
    };
  }

  // 메뉴별 권한: 관리자는 항상 전체. 점장·판매사가 볼 수 있는 메뉴·등록 가능 여부를 켜고 끔
  function permView(body) {
    const p = JSON.parse(JSON.stringify(DB.perms || {}));
    const mods = C.MODULES.filter(m => m.id !== 'home');
    const cur = (m, k, role) => { const o = p[m.id]; const arr = (o && o[k]) || m[k] || []; return arr.includes(role); };
    body.innerHTML = `<p class="hint">관리자는 항상 모든 메뉴를 봅니다. 점장·팀장과 판매사가 볼 수 있는 메뉴와 등록할 수 있는 메뉴를 고릅니다. 저장하면 바로 적용됩니다.</p>
      <div class="table-wrap"><table class="tbl perm"><thead><tr><th>메뉴</th><th>점장·팀장 보기</th><th>점장·팀장 등록</th><th>판매사 보기</th><th>판매사 등록</th></tr></thead><tbody>
      ${mods.map(m => `<tr><td data-l="메뉴"><small class="muted">${esc(m.group)}</small> ${esc(m.title)}</td>
        ${['manager', 'staff'].map(role => `<td data-l="${C.ROLES[role].name} 보기"><input type="checkbox" data-m="${m.id}" data-k="roles" data-r="${role}" ${cur(m, 'roles', role) ? 'checked' : ''}></td>
          <td data-l="${C.ROLES[role].name} 등록">${m.write ? `<input type="checkbox" data-m="${m.id}" data-k="write" data-r="${role}" ${cur(m, 'write', role) ? 'checked' : ''}>` : '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="row-btns"><button class="btn" id="perm-reset">기본값으로</button><button class="btn primary" id="perm-save">저장</button></div>`;
    $('#perm-save', body).onclick = async () => {
      const out = {};
      mods.forEach(m => {
        const pick = k => ['admin', ...['manager', 'staff'].filter(r => { const c = $(`[data-m="${m.id}"][data-k="${k}"][data-r="${r}"]`, body); return c && c.checked; })];
        out[m.id] = { roles: pick('roles') }; if (m.write) out[m.id].write = pick('write');
      });
      await DB.savePerms(out); toast('메뉴 권한을 저장했습니다', 'ok');
    };
    $('#perm-reset', body).onclick = async () => { await DB.savePerms({}); toast('기본값으로 돌렸습니다'); UI.route(); };
  }

  // ── 매장·IP 허용 ───────────────────────────
  VIEWS.stores = async (el) => {
    const ip = await DB.myIp();
    el.innerHTML = `<p class="hint">출근 인증에 쓰는 매장 인터넷 주소(IP)입니다. 매장 와이파이에 연결한 휴대폰으로 이 화면을 열면 아래 '지금 접속 IP'가 그 매장 IP입니다. 여러 개면 쉼표로 구분합니다.</p>
      <div class="card ipnow">지금 접속 IP: <b>${esc(ip)}</b></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>지역</th><th>매장</th><th>허용 IP</th><th>직원 수</th><th></th></tr></thead><tbody>
      ${DB.stores.map(s => `<tr><td data-l="지역">${esc(s.region)}</td><td data-l="매장"><b>${esc(s.name)}</b></td>
        <td data-l="허용 IP"><input class="ip-in" data-s="${s.id}" value="${esc((s.ips || []).join(', '))}" placeholder="예: 211.234.10.5"></td>
        <td data-l="직원 수">${DB.members.filter(m => m.store_id === s.id && m.active !== false).length}</td>
        <td><button class="btn sm" data-save="${s.id}">저장</button></td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-save]', el).forEach(b => b.onclick = async () => {
      const s = DB.storeOf(b.dataset.save), v = $(`.ip-in[data-s="${s.id}"]`, el).value;
      const ips = v.split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
      const bad = ips.filter(x => !/^\d{1,3}(\.\d{1,3}){3}$/.test(x) && !x.includes(':'));
      if (bad.length) return toast('IP 형식이 맞지 않습니다: ' + bad.join(', '), 'bad');
      await DB.saveStore({ ...s, ips }); toast(s.name + ' 저장했습니다', 'ok');
    });
  };

  // ── 활동 기록 ─────────────────────────────
  VIEWS.logs = async (el) => {
    const rows = await DB.logs();
    const acts = [...new Set(rows.map(l => l.action))];
    el.innerHTML = `<p class="hint">로그인·등록·수정·삭제·열람·상태 변경·출퇴근을 누가, 언제, 어느 IP·기기로 했는지 남깁니다. 서버 모드에서는 화면이 아니라 서버가 IP를 기록합니다.</p>
      <div class="filters"><span id="l-date"></span><select id="l-user"><option value="">직원 전체</option>${DB.members.map(m => `<option value="${m.uid}">${esc(m.name)}</option>`).join('')}</select>
        <select id="l-act"><option value="">동작 전체</option>${acts.map(a => `<option>${esc(a)}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" id="l-pc"> PC 접속만</label></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>시간</th><th>직원</th><th>동작</th><th>대상</th><th>IP</th><th>기기</th></tr></thead><tbody id="l-body"></tbody></table></div>`;
    const draw = () => {
      const u = $('#l-user', el).value, a = $('#l-act', el).value, pc = $('#l-pc', el).checked;
      const list = rows.filter(l => UI.inRange(UI.localDate(l.at), lst) && (!u || l.user_id === u) && (!a || l.action === a) && (!pc || l.device === 'PC')).slice(0, 500);
      $('#l-body', el).innerHTML = list.map(l => {
        const m = l.kind && DB.modOf(l.kind), d = l.detail || {};
        return `<tr><td data-l="시간">${dt(l.at)}</td><td data-l="직원">${esc(DB.memberName(l.user_id))}</td><td data-l="동작">${esc(l.action)}</td>
          <td data-l="대상">${m ? esc(m.title) + ' · ' : ''}${esc(d.title || d.status || d.name || d.store || '')}</td><td data-l="IP">${esc(l.ip || '')}</td><td data-l="기기">${esc(l.device || '')}</td></tr>`;
      }).join('') || '<tr><td colspan="6" class="empty">기록이 없습니다</td></tr>';
    };
    const lst = (VIEWS.logsDate ||= { from: '', to: '' });
    UI.dateRange($('#l-date', el), lst, draw, { label: '날짜' });
    $$('select,input', el).forEach(x => x.onchange = draw); draw();
  };

  // ── 수수료·급여 ───────────────────────────
  VIEWS.pay = async (el) => {
    const t = DB.today(), all = (await DB.list('sale')).filter(r => r.status === '개통' && r.owner === DB.me.uid);
    // 기본: 이번 달 1일부터 오늘까지(최대 30일)
    const pst = (VIEWS.payDate ||= { from: t.slice(0, 8) + '01', to: t.slice(8) === '31' ? DB.addDays(t.slice(0, 8) + '01', 29) : t });
    el.innerHTML = `
      <div class="filters"><span id="p-date"></span></div>
      <div class="cards">
        <div class="card"><h3>내 개통</h3><div class="big" id="p-mine"></div><p class="muted">판매일보 기준 · 수수료 금액은 아래 규칙이 정해지면 자동 계산</p></div>
        <div class="card"><h3>온라인팀</h3><p>온라인팀 판매사 수수료·급여표는 기존 실적관리에서 계속 계산합니다.</p>
          <a class="btn primary" href="${C.TOOLS[0].url}" target="_blank" rel="noopener">${icon('link', 14)} 온라인팀 실적관리 열기</a></div>
      </div>
      <div class="card"><h3>매장팀 정산 — 다음 단계에서 채울 항목</h3>
        <table class="tbl plain"><tbody>
          <tr><td><b>회사 수수료</b></td><td>본사에서 받는 정책 수수료(모델·유형·요금제별). 정책서 올리기 단계에서 자동 입력</td></tr>
          <tr><td><b>판매사 수수료</b></td><td>건당 기본 + 요금제·부가서비스 가산 − 대납·차감</td></tr>
          <tr><td><b>그레이드</b></td><td>월 개통 수에 따라 등급별 단가(예: 브론즈·실버·골드) — 관리자가 구간 설정</td></tr>
          <tr><td><b>급여</b></td><td>기본급 + 판매사 수수료 + 그레이드 가산 − 휴무·근태 차감(출퇴근 기록 연동)</td></tr>
        </tbody></table>
        <p class="hint">현재 매장팀 수수료 규칙을 주시면 여기에 설정 화면과 자동 계산을 붙입니다.</p></div>`;
    const draw = () => { $('#p-mine', el).innerHTML = `${all.filter(r => UI.inRange(r.ref_date, pst)).length}<em>건</em>`; };
    UI.dateRange($('#p-date', el), pst, draw, { label: '개통일' });
    draw();
  };

  // ── 카톡 명령어 ───────────────────────────
  const CMDS = [
    ['/재고 모델명', '모델별 매장 재고 수량 (재고 현황 메뉴에서 읽음)', '준비 중'],
    ['/실적', '오늘·이번 달 개통 수, 매장 순위', '준비 중'],
    ['/공지', '최근 필독 공지 제목', '준비 중'],
    ['/승인', '나에게 온 승인 대기 건수(점장·관리자)', '준비 중'],
    ['/알바몬', '알바몬 지원자 현황 안내', '준비 중 · 연결 방법 확인 필요'],
  ];
  VIEWS.bot = async (el) => {
    el.innerHTML = `<p class="hint">카카오톡에서 명령어를 치면 사내망 자료로 답하는 봇입니다. 아래 명령어부터 붙일 예정입니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>명령어</th><th>하는 일</th><th>상태</th></tr></thead><tbody>
      ${CMDS.map(c => `<tr><td data-l="명령어"><code>${esc(c[0])}</code></td><td data-l="하는 일">${esc(c[1])}</td><td data-l="상태"><span class="badge amber">${esc(c[2])}</span></td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h3>연결 방식(확인 필요)</h3>
        <p><b>카카오톡 채널 챗봇</b>: 직원이 회사 카톡 채널에 명령어를 보내면 서버가 답함. 공식 방식이라 계정 정지 위험이 없음. 단, 단체방에는 못 들어가고 1:1로만 답함.</p>
        <p><b>단체방 봇</b>: 개인 카톡 계정을 자동으로 움직이는 방식이라 카카오 약관 위반·계정 정지 위험이 있어 추천하지 않음.</p>
        <p><b>사내 메신저 연동</b>: 사내망 안에 알림함을 두고, 승인·공지가 생기면 카톡 알림톡으로 알려 주는 방식이 현실적임(알림톡은 건당 비용).</p></div>`;
  };

})();
