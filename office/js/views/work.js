// 승인함 · 출퇴근 · 게시판(공지·정책, 읽음 확인)
(() => {
  const C = window.CFG;
  const { esc, $, $$, won, md, dt, icon, badge, toast, drawer, closeDrawer } = UI;

  // ── 승인함 ───────────────────────────────
  VIEWS.approvals = async (el) => {
    const list = await VIEWS._pending();
    const groups = {};
    list.forEach(p => (groups[p.mod.id] ||= { mod: p.mod, items: [] }).items.push(p.r));
    el.innerHTML = `<p class="hint">대납 승인·개통 취소·휴무·해피콜 확인·재고 실사 서명처럼 팀장·이사·관리자 확인이 필요한 건이 모입니다. 오래된 건부터 보입니다.</p>
      ${list.length ? Object.values(groups).map(g => `
        <div class="card"><h3>${icon(g.mod.icon, 16)} ${esc(g.mod.title)} <b class="num">${g.items.length}</b></h3>
          ${g.items.map(r => {
            const ok = g.mod.statuses[1], no = g.mod.statuses[g.mod.statuses.length - 1];
            return `<div class="apv" data-id="${r.id}" data-mod="${g.mod.id}">
              <div class="apv-main" data-open><b>${esc(DB.summary(r))}</b>
                <small>${esc(DB.memberName(r.owner))} · ${esc((DB.storeOf(r.store_id) || {}).name || '')} · ${dt(r.created_at)}${r.data.amount ? ' · ' + won(r.data.amount) : ''}</small></div>
              <div class="apv-btns">${g.mod.id === 'stockcheck' ? '<button class="btn sm primary" data-open>열어서 서명</button>'
                : `<button class="btn sm primary" data-st="${ok}">${esc(ok)}</button><button class="btn sm danger" data-st="${no}">${esc(no)}</button>`}</div></div>`;
          }).join('')}</div>`).join('') : '<div class="empty">승인할 건이 없습니다</div>'}`;
    $$('.apv', el).forEach(row => {
      const mod = DB.modOf(row.dataset.mod), id = row.dataset.id;
      $$('[data-open]', row).forEach(b => b.onclick = () => mod.id === 'stockcheck' ? DB.get(id).then(r => VIEWS._openForm(mod, r)) : VIEWS._openDetail(mod, id));
      $$('[data-st]', row).forEach(b => b.onclick = async () => {
        const st = b.dataset.st, isNo = st === mod.statuses[mod.statuses.length - 1];
        const why = isNo ? prompt(`'${st}' 사유를 적어 주세요`) : '';
        if (why === null) return;
        await DB.setStatus(id, st, why || ''); toast(`${st} 처리했습니다`, 'ok'); UI.route(); UI.refreshCounts();
      });
    });
  };

  // ── 출퇴근 ───────────────────────────────
  VIEWS.attend = async (el) => {
    const me = DB.me, t = DB.today();
    const rows = await DB.list('attend');
    const mineToday = rows.filter(r => r.owner === me.uid && r.ref_date === t);
    const inR = mineToday.find(r => r.data.type === 'in'), outR = mineToday.find(r => r.data.type === 'out');
    const st = DB.storeOf(me.store_id) || { ips: [] };
    const dv = DB.device();
    const ipTxt = v => v === true ? '<span class="badge green">매장 IP</span>' : v === false ? '<span class="badge red">매장 밖</span>' : '<span class="badge gray">IP 미등록</span>';
    const devTxt = d => d === 'PC' ? `<span class="badge amber">${esc(d)}</span>` : esc(d || '');

    el.innerHTML = `
      <div class="att-box">
        <div class="att-now"><b>${esc(st.name || '')}</b> · ${t}<br><small>지금 기기: ${esc(dv.kind)} (${esc(dv.os)})</small></div>
        <div class="att-btns">
          <button class="btn primary huge" id="att-in" ${inR ? 'disabled' : ''}>${inR ? `출근 ${esc(inR.data.time)}` : '출근'}</button>
          <button class="btn huge" id="att-out" ${!inR || outR ? 'disabled' : ''}>${outR ? `퇴근 ${esc(outR.data.time)}` : '퇴근'}</button>
        </div>
        <p class="hint">매장 와이파이에 연결한 휴대폰으로 눌러 주세요. 접속 IP를 서버가 직접 읽어 매장 IP와 맞는지, 휴대폰이 아닌 기기(PC)로 눌렀는지 함께 기록합니다.
          ${!st.ips.length ? '<br><b>이 매장은 아직 IP가 등록되지 않아 위치 확인 없이 기록됩니다.</b>' : ''}
          ${DB.mode === 'demo' ? '<br>시험 모드에서는 실제 IP를 확인할 수 없습니다.' : ''}</p>
      </div>
      <div class="filters"><span id="a-date"></span>
        ${me.role !== 'staff' ? `<label class="chk"><input type="checkbox" id="a-bad"> 매장 밖·PC만</label>` : ''}</div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>시간</th><th>구분</th>${me.role !== 'staff' ? '<th>직원</th><th>매장</th>' : ''}<th>위치</th><th>기기</th></tr></thead><tbody id="a-body"></tbody></table></div>`;

    const draw = () => {
      const bad = $('#a-bad', el) && $('#a-bad', el).checked;
      const list = rows.filter(r => UI.inRange(r.ref_date, ast) && (!bad || r.data.ipOk === false || r.data.device === 'PC'));
      $('#a-body', el).innerHTML = list.map(r => `<tr><td data-l="날짜">${md(r.ref_date)}</td><td data-l="시간">${esc(r.data.time)}</td><td data-l="구분">${badge(r.status)}</td>
        ${me.role !== 'staff' ? `<td data-l="직원">${esc(DB.memberName(r.owner))}</td><td data-l="매장">${esc((DB.storeOf(r.store_id) || {}).name || '')}</td>` : ''}
        <td data-l="위치">${ipTxt(r.data.ipOk)} <small class="muted">${esc(r.data.ip || '')}</small></td><td data-l="기기">${devTxt(r.data.device)}</td></tr>`).join('')
        || '<tr><td colspan="7" class="empty">기록이 없습니다</td></tr>';
    };
    const ast = (VIEWS.attendDate ||= { from: '', to: '' });
    UI.dateRange($('#a-date', el), ast, draw, { label: '날짜' }); if ($('#a-bad', el)) $('#a-bad', el).onchange = draw;
    draw();
    const act = async type => {
      try {
        const r = await DB.checkIn(type);
        toast((type === 'in' ? '출근' : '퇴근') + ' 기록했습니다' + (r.ipOk === false ? ' · 매장 IP가 아닙니다' : ''), r.ipOk === false ? 'bad' : 'ok');
        UI.route();
      } catch (e) { toast('기록하지 못했습니다: ' + e.message, 'bad'); }
    };
    $('#att-in', el).onclick = () => act('in');
    $('#att-out', el).onclick = () => act('out');
  };

  // ── 게시판(공지·정책) ───────────────────────
  VIEWS.board = async (el, mod, sub) => {
    const secret = !!mod.secret;
    const rows = (await DB.list(mod.kind)).sort((a, b) => (b.data.pin ? 1 : 0) - (a.data.pin ? 1 : 0) || b.created_at.localeCompare(a.created_at));
    const read = await DB.myReads();
    const canW = DB.canWrite(mod);
    const reader = secret && DB.canReadSecret(mod); // 비밀 제보함을 열람할 권한이 있는 사람(대표·관리자 등)
    const bst = ((VIEWS.board.dstate ||= {})[mod.id] ||= { from: '', to: '' });
    // 제목 대신 보일 한 줄 — 마음의 편지처럼 제목이 비어 있으면 내용 앞부분을 보여줌
    const line = r => (r.data.title || '').trim() || (r.data.body || '').trim().split('\n')[0].slice(0, 40) || '(제목 없음)';
    el.innerHTML = `
      <div class="view-head"><p class="hint">${esc(mod.desc)}</p>${canW ? `<button class="btn primary" id="b-new">${icon('plus', 16)} ${esc(mod.writeLabel || '글쓰기')}</button>` : ''}</div>
      ${mod.notice ? `<div class="lock-note">${esc(mod.notice)}</div>` : ''}
      ${secret && !reader ? `<p class="hint">여기 쓴 글은 <b>나</b>와 열람 권한자에게만 보입니다. 아래 목록에는 내가 보낸 글만 나타납니다.</p>` : ''}
      <div class="filters"><span id="b-date"></span><small class="muted">${secret ? (reader ? '전 직원이 보낸 글이 모입니다' : '내가 보낸 글만 보입니다') : '필독 글은 날짜와 상관없이 항상 보입니다'}</small></div>
      <div class="board">${rows.filter(r => r.data.pin || UI.inRange(UI.localDate(r.created_at), bst)).map(r => `<a class="post ${read.has(r.id) ? '' : 'unread'}" href="#/${mod.id}/${r.id}" data-id="${r.id}">
        ${!secret && r.data.pin ? '<span class="badge red">필독</span>' : ''}<b>${esc(line(r))}</b>${read.has(r.id) ? '' : '<i class="dot"></i>'}
        <small>${secret && reader ? esc(DB.memberName(r.owner)) + ' · ' : ''}${dt(r.created_at)}${r.data.file ? ' · ' + icon('clip', 12) : ''}</small></a>`).join('') || `<div class="empty">${secret ? '보낸 글이 없습니다' : '글이 없습니다'}</div>`}</div>`;
    UI.dateRange($('#b-date', el), bst, () => VIEWS.board(el, mod), { label: '작성일' });
    if (canW) $('#b-new', el).onclick = () => writeForm(mod);
    $$('.post', el).forEach(a => a.onclick = e => { e.preventDefault(); openPost(mod, a.dataset.id); });
    if (sub) openPost(mod, sub);
  };

  function writeForm(mod, r) {
    const d = (r && r.data) || {};
    const secret = !!mod.secret;
    const title = r ? '글 수정' : (mod.writeLabel || '글쓰기') + ' · ' + mod.title;
    const box = drawer(title, `<form class="form" id="b-form">
      ${secret && mod.notice ? `<div class="lock-note">${esc(mod.notice)} 안심하고 쓰셔도 됩니다.</div>` : ''}
      <label class="fld wide"><span>제목 ${secret ? '<small class="muted">(선택)</small>' : '<i class="req">*</i>'}</span><input name="title" ${secret ? '' : 'required'} value="${esc(d.title || '')}"${secret ? ' placeholder="비워 두어도 됩니다"' : ''}></label>
      <label class="fld wide"><span>내용 <i class="req">*</i></span><textarea name="body" rows="10" required${secret ? ' placeholder="하고 싶은 이야기를 자유롭게 적어 주세요"' : ''}>${esc(d.body || '')}</textarea></label>
      <label class="fld wide"><span>첨부${secret ? '(사진·파일, 선택)' : '(정책서 PDF·이미지)'}</span><input type="file" name="file">${d.file ? `<small class="had">올린 파일: ${esc(d.file.name)}</small>` : ''}</label>
      ${secret ? '' : `<label class="fld check"><input type="checkbox" name="pin" ${d.pin ? 'checked' : ''}> 필독(맨 위 고정)</label>`}
      <div class="row-btns"><button type="button" class="btn" data-x>취소</button><button class="btn primary">${r ? '저장' : (secret ? '보내기' : '올리기')}</button></div></form>`, { wide: true });
    $('[data-x]', box).onclick = closeDrawer;
    $('#b-form', box).onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      const data = { ...d, title: f.title.value.trim(), body: f.body.value, pin: secret ? false : f.pin.checked };
      if (f.file.files[0]) data.file = await DB.upload(f.file.files[0]);
      await DB.save(mod.kind, { ...(r || {}), status: secret ? '접수' : '게시', ref_date: DB.today(), data, store_id: (r && r.store_id) || DB.me.store_id });
      closeDrawer(); toast(secret ? '보냈습니다' : '올렸습니다', 'ok'); UI.route();
    };
  }

  async function openPost(mod, id) {
    const r = await DB.get(id); if (!r) return toast('글을 찾을 수 없습니다', 'bad');
    await DB.markRead(id); DB.log('열람', mod.kind, id, { title: r.data.title });
    const secret = !!mod.secret;
    const isOwner = r.owner === DB.me.uid;
    const isW = isOwner || DB.isFull();
    const title = (r.data.title || '').trim() || (secret ? '마음의 편지' : '');
    const fu = r.data.file ? await DB.fileUrl(r.data.file) : '';
    const box = drawer(mod.title, `
      ${secret && mod.notice ? `<div class="lock-note">${esc(mod.notice)}</div>` : ''}
      <div class="detail-head">${!secret && r.data.pin ? '<span class="badge red">필독</span>' : ''} <b>${esc(title)}</b><small>${secret && !DB.canReadSecret(mod) && !isOwner ? '' : esc(DB.memberName(r.owner)) + ' · '}${dt(r.created_at)}</small></div>
      <div class="pre post-body">${esc(r.data.body)}</div>
      ${r.data.file ? `<p>${fu ? (r.data.file.type || '').startsWith('image/') ? `<img class="post-img" src="${fu}">` : `<a href="${fu}" target="_blank">${icon('clip', 14)} ${esc(r.data.file.name)}</a>` : `${icon('clip', 14)} ${esc(r.data.file.name)}`}</p>` : ''}
      ${!secret && (isW || DB.canApprove()) ? '<section class="reads"><h4>읽음 확인</h4><div id="read-box">불러오는 중…</div></section>' : ''}
      ${isW ? `<div class="row-btns">${isOwner ? '<button class="btn" data-edit>수정</button>' : ''}<button class="btn danger" data-del>삭제</button></div>` : ''}`, { wide: true, onClose: () => UI.refreshCounts() });
    if ($('#read-box', box)) {
      const rd = await DB.reads(id), done = new Set(rd.map(x => x.user_id));
      const targets = DB.members.filter(m => m.active !== false && (DB.seesAll() || DB.regionOf(m.store_id) === DB.me.region));
      const yes = targets.filter(m => done.has(m.uid)), no = targets.filter(m => !done.has(m.uid));
      $('#read-box', box).innerHTML = `<p><b>${yes.length}</b> / ${targets.length}명 읽음</p>
        <div class="read-cols"><div><small>안 읽음 ${no.length}</small>${no.map(m => `<span class="chip red">${esc(m.name)}</span>`).join('') || '<span class="muted">없음</span>'}</div>
        <div><small>읽음 ${yes.length}</small>${yes.map(m => { const x = rd.find(z => z.user_id === m.uid); return `<span class="chip">${esc(m.name)} <i>${dt(x.read_at)}</i></span>`; }).join('') || '<span class="muted">없음</span>'}</div></div>`;
    }
    const ed = $('[data-edit]', box); if (ed) ed.onclick = () => writeForm(mod, r);
    const dl = $('[data-del]', box); if (dl) dl.onclick = async () => { if (await UI.confirmBox('이 글을 지웁니다.', '삭제')) { await DB.remove(id); UI.route(); } };
  }
})();
