// 더끌림 사내망 — 데이터 계층
// 시험 모드: 이 브라우저에만 저장(localStorage) / 서버 모드: Supabase(실적관리와 같은 계정)
// 화면 코드는 DB.* 만 부르고, 어디에 저장되는지는 몰라도 되게 만듦
window.DB = (() => {
  const C = window.CFG;
  const LS = 'ggr-office-demo-v3';   // 11/30 포인트·약정·대납분리로 v3
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now() + Math.random().toString(16).slice(2));
  const now = () => new Date().toISOString();
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

  let mode = 'demo';           // demo | server
  let sb = null;
  let me = null;               // { uid, name, role, store_id, region }
  let cache = { stores: [], members: [], perms: {}, menu: [], models: null };

  // ── 공통: 권한 ─────────────────────────────
  const storeOf = id => cache.stores.find(s => s.id === id);
  const regionOf = sid => (storeOf(sid) || {}).region || '';
  const modOf = kindOrId => C.MODULES.find(m => m.kind === kindOrId || m.id === kindOrId);

  // 권한 묶음 — 대표·관리자는 전체 통과, 이사는 전 매장 열람·승인
  const FULL = ['ceo', 'admin'];               // 전체 통과(관리 설정 포함)
  const SEE_ALL = ['ceo', 'admin', 'director']; // 전 매장 데이터 열람
  const APPROVERS = ['ceo', 'admin', 'director', 'manager']; // 승인 가능(12/1 점장 제외 — 팀장 이상만)

  // 메뉴 권한: 관리자가 '직원·권한'에서 바꾼 값이 있으면 그걸, 없으면 config 기본값
  function canSee(mod, role = me && me.role) {
    if (!role) return false;
    if (FULL.includes(role)) return true;
    const o = cache.perms[mod.id];
    return (o && o.roles ? o.roles : mod.roles).includes(role);
  }
  function canWrite(mod, role = me && me.role) {
    if (FULL.includes(role)) return true;
    const o = cache.perms[mod.id];
    return ((o && o.write) || mod.write || []).includes(role);
  }
  function canApprove() { return me && APPROVERS.includes(me.role); }
  function seesAll() { return me && SEE_ALL.includes(me.role); } // 대표·관리자·이사 = 전 매장
  function isFull() { return me && FULL.includes(me.role); }      // 대표·관리자 = 전체·관리 설정

  // 비밀 제보함(앱 불편 신고·마음의 편지) 열람 권한 — 관리자가 '직원·권한'에서 지정, 기본은 대표·관리자(readRoles)
  function canReadSecret(mod, role = me && me.role) {
    if (!role) return false;
    const o = cache.perms[mod.id];
    return ((o && o.read) || mod.readRoles || []).includes(role);
  }

  // 이 기록을 내가 볼 수 있나 (서버에선 RLS가 같은 규칙으로 막음)
  function visible(r) {
    if (!me) return false;
    const m = modOf(r.kind);
    // 비밀 제보함: 내가 보낸 글이거나, 열람 권한을 받은 사람만 (전 매장 열람·공개 규칙보다 먼저 막음)
    if (m && m.secret) return r.owner === me.uid || canReadSecret(m);
    if (SEE_ALL.includes(me.role)) return true;   // 대표·관리자·이사 = 전 매장
    if (m && m.view === 'board') return true;      // 공지·정책 게시판은 전원 공개
    if (r.owner === me.uid) return true;           // 내가 등록한 건
    if (me.role === 'manager') return regionOf(r.store_id) === me.region; // 팀장 = 내 지역
    if (me.role === 'store') return r.store_id === me.store_id;           // 점장 = 내 매장
    if (m && m.scope === 'store') return r.store_id === me.store_id;      // 매장 공유 메뉴(재고 등)
    return false;                                   // 판매사 = 내 건만
  }

  // ── 시험 모드 저장소 ─────────────────────────
  const demo = {
    load() {
      try { return JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { return null; }
    },
    save(d) { localStorage.setItem(LS, JSON.stringify(d)); },
    get d() { if (!this._d) this._d = this.load() || seed(); return this._d; },
    flush() { this.save(this._d); }
  };

  function seed() {
    const stores = C.STORES.map(s => ({ ...s }));
    const members = [
      { uid: 'u-ceo', name: '대표(시험)', role: 'ceo', store_id: 's25', active: true },
      { uid: 'u-admin', name: '관리자(시험)', role: 'admin', store_id: 's25', active: true, erp_pid: 'p3' },
      { uid: 'u-dir', name: '이사(시험)', role: 'director', store_id: 's25', active: true },
      { uid: 'u-mgr', name: '남부 팀장(시험)', role: 'manager', store_id: 's01', active: true },
      { uid: 'u-store', name: '신림역점 점장(시험)', role: 'store', store_id: 's01', active: true },
      { uid: 'u-staff', name: '판매사(시험)', role: 'staff', store_id: 's01', active: true },
      { uid: 'u-staff3', name: '판매사3(시험)', role: 'staff', store_id: 's01', active: true },
      { uid: 'u-staff4', name: '판매사4(시험)', role: 'staff', store_id: 's01', active: true },
      { uid: 'u-staff2', name: '판매사2(시험)', role: 'staff', store_id: 's11', active: true },
    ];
    const t = today();
    const d = (n) => { const x = new Date(t); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const rec = (kind, owner, store_id, status, ref_date, data) => ({
      id: uid(), kind, owner, store_id, status, ref_date, data, created_at: now(), updated_at: now(),
      history: [{ at: now(), by: owner, act: '등록', status }], sample: true
    });
    const s1 = rec('sale', 'u-staff', 's01', '개통', t, { cust: '예시고객A', phone: '010-0000-0001', type: '번호이동', model: '갤럭시 S26 256', plan: '5G 프리미어 에센셜', contract: '공시지원금', daenap_official: 100000, daenap_etc: 50000, daenap: 150000, addons: ['폰안심패스(슬림형 제외)', '통화편의팩'], splans: ['티빙 플러스플랜130'], from_ob: true, plan3: '5G 스탠다드', plan6: '5G 라이트', promises: [{ date: d(7), what: '케이스·필름 증정' }] });
    const s2 = rec('sale', 'u-staff', 's01', '개통', d(-1), { cust: '예시고객B', phone: '010-0000-0002', type: '기기변경', model: '아이폰18 프로 256', plan: '5G 시그니처', contract: '선택약정할인', daenap_etc: 80000, daenap: 80000, addons: ['V컬러링 음악감상 플러스'], used_model: '아이폰16 프로', used_cond: '액정 잔기스', plan3: '5G 스탠다드' });
    const s3 = rec('sale', 'u-staff2', 's11', '개통', d(-2), { cust: '예시고객C', phone: '010-0000-0003', type: '번호이동', model: 'Z플립8 256', plan: '5G 스탠다드', contract: '공시지원금', promises: [{ date: d(28), what: '부가서비스 삭제' }] });
    // 93일 전·181일 전 개통 → 오늘·지난 할 일 예시
    const s4 = rec('sale', 'u-staff', 's01', '개통', d(-93), { cust: '예시고객D', phone: '010-0000-0004', type: '번호이동', model: '갤럭시 S25 256', plan: '5G 프리미어 에센셜', contract: '공시지원금', daenap_official: 120000, daenap: 120000, addons: ['대명U라이프'], plan3: '5G 스탠다드', plan6: '5G 슬림' });
    const s5 = rec('sale', 'u-staff2', 's11', '개통', d(-183), { cust: '예시고객E', phone: '010-0000-0005', type: '기기변경', model: '아이폰17 128', plan: '5G 시그니처', plan6: '5G 스탠다드' });
    const s6 = rec('sale', 'u-mgr', 's01', '개통', d(-95), { cust: '예시고객F', phone: '010-0000-0006', type: '번호이동', model: 'Z폴드8 256', plan: '5G 프리미어 플러스', plan3: '5G 프리미어 에센셜', promises: [{ date: t, what: '부가서비스 삭제' }] });
    // OB(아웃바운드) 예시 — AI 1차 판정 결과(data.ai)까지 넣어 둠
    const recF = { name: '상담녹취_예시.m4a', type: 'audio/mp4', size: 482000 };
    const okAi = (reasons) => ({ at: now(), by: 'AI(규칙 기반)', verdict: '정상오비', reasons, engine: 'rule' });
    const badAi = (reasons) => ({ at: now(), by: 'AI(규칙 기반)', verdict: '비정상오비', reasons, engine: 'rule' });
    const ob = (owner, store, status, ref_date, data) => rec('ob', owner, store, status, ref_date, data);
    const obs = [
      ob('u-staff', 's01', '정상오비', t, { cust: '김민수', phone: '010-1111-2222', rec: recF, summary: 'S26 번호이동 요금제·공시지원금 안내, 내일 오후 방문 상담 약속', success: true, sale: s1.id, ai: okAi(['상담 녹취 파일 첨부 확인', '상품 안내·영업 상담 내용 확인']) }),
      ob('u-staff', 's01', '정상오비', t, { cust: '이영희', phone: '010-3333-4444', rec: recF, summary: '기기변경 상담, 아이폰18 재고·기기값 안내 후 비교 검토하기로 함', success: false, ai: okAi(['상담 녹취 파일 첨부 확인', '상품 안내·영업 상담 내용 확인']) }),
      ob('u-staff', 's01', '비정상오비', t, { cust: '박철수', phone: '010-5555-6666', rec: recF, summary: '안부', ai: badAi(['상담 녹취 파일 첨부 확인', '실질 영업 상담 내용 확인 불가 — 상담 내용을 구체적으로 적어 주세요']) }),
      ob('u-staff2', 's11', '정상오비', t, { cust: '정수진', phone: '010-7777-8888', rec: recF, summary: '번호이동 요금제 상담, 결합할인·부가서비스 안내', success: true, ai: okAi(['상담 녹취 파일 첨부 확인', '상품 안내·영업 상담 내용 확인']) }),
      ob('u-mgr', 's01', '정상오비', d(-1), { cust: '최동욱', phone: '010-9999-0000', rec: recF, summary: '기기변경 상담 및 휴대폰 보험 안내', success: false, ai: okAi(['상담 녹취 파일 첨부 확인', '상품 안내·영업 상담 내용 확인']) }),
    ];
    const records = [
      s1, s2, s3, s4, s5, s6, ...obs,
      rec('daenap', 'u-staff', 's01', '승인 대기', d(1), { sale: s1.id, cust: '예시고객A', amount: 150000, way: '계좌이체', account: '예시고객A' }),
      rec('used', 'u-staff', 's01', '미수거', d(-1), { cust: '예시고객B', cat: '보상기변 반납', sale: s2.id, model: '아이폰16 프로', cond: '액정 잔기스', checks: [] }),
      rec('request', 'u-staff', 's01', '승인 대기', t, { cat: '대납 승인', sale: s1.id, title: '예시고객A 대납 15만원 승인 요청', body: '번호이동 경쟁사 대응', amount: 150000 }),
      rec('notice', 'u-admin', 's25', '게시', t, { title: '[예시] 근무표 안내', body: '휴무는 점장·관리자가 근무표에서 직원·날짜별로 직접 지정합니다. 각자 달력에서 매장 근무·휴무 인원을 확인할 수 있습니다.', pin: true }),
      rec('appfeedback', 'u-staff', 's01', '접수', t, { title: '판매 입력 저장이 가끔 느려요', body: '첨부가 큰 날 저장 버튼을 누르면 몇 초 멈춥니다. 확인 부탁드립니다.' }),
      rec('heartletter', 'u-staff2', 's11', '접수', d(-1), { title: '', body: '요즘 매장이 바쁜데 다들 고생이 많습니다. 늘 챙겨주셔서 감사합니다.' }),
      // 근무표 휴무 예시(점장이 지정 — 작성자는 점장, data.uid가 휴무 당사자)
      rec('leave', 'u-mgr', 's01', '휴무', t,    { uid: 'u-staff',  name: '판매사(시험)',  cat: '정기 휴무' }),
      rec('leave', 'u-mgr', 's01', '휴무', d(1), { uid: 'u-staff3', name: '판매사3(시험)', cat: '연차' }),
      rec('leave', 'u-mgr', 's01', '휴무', d(2), { uid: 'u-staff4', name: '판매사4(시험)', cat: '오전 반차' }),
    ];
    return { stores, members, records, comments: [], reads: [], logs: [], perms: {}, meUid: 'u-admin' };
  }

  // ── 서버 모드 ──────────────────────────────
  const fromRow = r => ({ id: r.id, kind: r.kind, owner: r.owner, store_id: r.store_id, status: r.status,
    ref_date: r.ref_date, data: r.data || {}, history: r.history || [], created_at: r.created_at, updated_at: r.updated_at });
  const toRow = r => ({ id: r.id, kind: r.kind, store_id: r.store_id, status: r.status, ref_date: r.ref_date || null,
    data: r.data, history: r.history });
  const err = e => { throw new Error(e.message || String(e)); };

  // ── 공개 함수 ──────────────────────────────
  async function init() {
    if (C.SERVER.enabled && window.supabase) {
      mode = 'server';
      sb = window.supabase.createClient(C.SERVER.url, C.SERVER.key,
        { auth: { storageKey: C.SERVER.storageKey, persistSession: true, autoRefreshToken: true } });
      const { data } = await sb.auth.getSession();
      if (!data.session) return { needLogin: true };
      return loadMe();
    }
    mode = 'demo';
    const d = demo.d;
    cache.stores = d.stores; cache.members = d.members; cache.perms = d.perms || {}; cache.menu = d.menu || []; cache.models = d.models || null;
    setMe(d.meUid);
    return { ok: true };
  }

  function setMe(u) {
    const m = cache.members.find(x => x.uid === u) || cache.members[0];
    me = { ...m, region: regionOf(m.store_id) };
  }

  async function loadMe() {
    const r = await sb.rpc('ggr_me');
    if (r.error) return { error: r.error.message };
    if (r.data && r.data.inactive) return { inactive: true, email: r.data.email };
    if (!r.data || !r.data.role) return { notMember: true, email: r.data && r.data.email };
    const [st, mb, pm, mn, mdl] = await Promise.all([
      sb.from('ggr_stores').select('*').order('ord'),
      sb.from('ggr_members').select('*').order('name'),
      sb.from('ggr_settings').select('data').eq('key', 'perms').maybeSingle(),
      sb.from('ggr_settings').select('data').eq('key', 'menu').maybeSingle(),
      sb.from('ggr_settings').select('data').eq('key', 'models').maybeSingle()
    ]);
    cache.stores = st.data || []; cache.members = (mb.data || []).map(x => ({ ...x, uid: x.user_id }));
    cache.perms = (pm.data && pm.data.data) || {};
    cache.menu = (mn.data && mn.data.data) || [];
    cache.models = (mdl.data && mdl.data.data) || null;
    me = { uid: r.data.uid, name: r.data.name, role: r.data.role, store_id: r.data.store_id, region: regionOf(r.data.store_id) };
    // 온라인팀 실적관리(erp_people)와 연결된 직원이면 판매 입력에 온라인 실적 칸이 보임
    const mine = cache.members.find(x => x.uid === me.uid); me.erp_pid = (mine && mine.erp_pid) || '';
    log('로그인', null, null, { device: device() });
    return { ok: true };
  }

  // 기존 실적관리와 같은 아이디 규칙: 아이디 → erp.아이디@theggeulrim.com
  async function login(id, pw) {
    const em = id.includes('@') ? id.trim() : 'erp.' + id.trim().toLowerCase() + '@theggeulrim.com';
    const r = await sb.auth.signInWithPassword({ email: em, password: pw });
    if (r.error) return { error: r.error.message.includes('Invalid') ? '아이디 또는 비밀번호가 맞지 않습니다' : r.error.message };
    return loadMe();
  }
  async function logout() {
    if (mode === 'server') { await log('로그아웃'); await sb.auth.signOut(); }
    location.reload();
  }

  async function list(kind) {
    if (mode === 'server') {
      const r = await sb.from('ggr_records').select('*').eq('kind', kind).order('created_at', { ascending: false }).limit(2000);
      if (r.error) err(r.error);
      return r.data.map(fromRow);
    }
    return demo.d.records.filter(r => r.kind === kind && visible(r))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  async function listMany(kinds) {
    const out = {};
    await Promise.all(kinds.map(async k => { out[k] = await list(k); }));
    return out;
  }
  async function get(id) {
    if (mode === 'server') {
      const r = await sb.from('ggr_records').select('*').eq('id', id).maybeSingle();
      return r.data ? fromRow(r.data) : null;
    }
    const r = demo.d.records.find(x => x.id === id);
    return r && visible(r) ? r : null;
  }

  async function save(kind, rec, opt = {}) {
    const isNew = !rec.id;
    const r = { ...rec, kind };
    if (isNew) {
      r.id = uid(); r.owner = me.uid; r.created_at = now();
      r.store_id = r.store_id || me.store_id;
      r.history = [{ at: now(), by: me.uid, act: '등록', status: r.status }];
    } else {
      r.history = [...(r.history || []), { at: now(), by: me.uid, act: '수정' }];
    }
    r.updated_at = now();
    if (mode === 'server') {
      const q = isNew ? sb.from('ggr_records').insert(toRow(r)).select().single()
                      : sb.from('ggr_records').update(toRow(r)).eq('id', r.id).select().single();
      const x = await q; if (x.error) err(x.error);
      if (!opt.quiet) await log(isNew ? '등록' : '수정', kind, r.id, { title: summary(r) });
      return fromRow(x.data);
    }
    const arr = demo.d.records;
    const i = arr.findIndex(x => x.id === r.id);
    if (i >= 0) arr[i] = r; else arr.push(r);
    if (!opt.noFlush) demo.flush();
    if (!opt.quiet) await log(isNew ? '등록' : '수정', kind, r.id, { title: summary(r) });
    return r;
  }

  // 일괄 저장 뒤 한 번만 기록(시험 모드는 마지막에 한 번 저장)
  function flush() { if (mode === 'demo') demo.flush(); }

  async function remove(id) {
    const r = await get(id);
    if (mode === 'server') {
      const x = await sb.from('ggr_records').delete().eq('id', id); if (x.error) err(x.error);
    } else {
      demo.d.records = demo.d.records.filter(x => x.id !== id); demo.flush();
    }
    await log('삭제', r && r.kind, id, { title: r && summary(r) });
  }

  // 승인·반려·상태 바꾸기 — 이력에 누가·언제·사유 남김
  async function setStatus(id, status, comment = '') {
    const r = await get(id); if (!r) throw new Error('기록을 찾을 수 없습니다');
    r.status = status;
    r.history = [...(r.history || []), { at: now(), by: me.uid, act: '상태 변경', status, comment }];
    r.updated_at = now();
    if (mode === 'server') {
      const x = await sb.rpc('ggr_set_status', { p_id: id, p_status: status, p_comment: comment }); if (x.error) err(x.error);
    } else { demo.flush(); }
    await log('상태 변경', r.kind, id, { status, comment, title: summary(r) });
    return r;
  }

  // 댓글
  async function comments(rid) {
    if (mode === 'server') {
      const r = await sb.from('ggr_comments').select('*').eq('record_id', rid).order('created_at'); return r.data || [];
    }
    return demo.d.comments.filter(c => c.record_id === rid);
  }
  async function addComment(rid, body) {
    const c = { id: uid(), record_id: rid, user_id: me.uid, body, created_at: now() };
    if (mode === 'server') { const x = await sb.from('ggr_comments').insert({ record_id: rid, body }); if (x.error) err(x.error); }
    else { demo.d.comments.push(c); demo.flush(); }
    await log('댓글', null, rid, { body: body.slice(0, 40) });
    return c;
  }

  // 공지 읽음
  async function reads(rid) {
    if (mode === 'server') { const r = await sb.from('ggr_reads').select('*').eq('record_id', rid); return r.data || []; }
    return demo.d.reads.filter(x => x.record_id === rid);
  }
  async function myReads() {
    if (mode === 'server') { const r = await sb.from('ggr_reads').select('record_id').eq('user_id', me.uid); return new Set((r.data || []).map(x => x.record_id)); }
    return new Set(demo.d.reads.filter(x => x.user_id === me.uid).map(x => x.record_id));
  }
  async function markRead(rid) {
    if (mode === 'server') { await sb.from('ggr_reads').upsert({ record_id: rid, user_id: me.uid }); }
    else if (!demo.d.reads.some(x => x.record_id === rid && x.user_id === me.uid)) {
      demo.d.reads.push({ record_id: rid, user_id: me.uid, read_at: now() }); demo.flush();
    }
  }

  // 활동 기록 — 서버에선 IP·기기를 서버 함수가 직접 기록(화면이 속일 수 없게)
  function device() {
    const ua = navigator.userAgent;
    const app = /; wv\)/.test(ua) || /kr\.theggeulrim/.test(ua);
    const mobile = /Android|iPhone|iPad/i.test(ua);
    return { kind: app ? '앱' : mobile ? '휴대폰 브라우저' : 'PC', os: /Android/.test(ua) ? '안드로이드' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? '맥' : /Windows/.test(ua) ? '윈도우' : '기타', ua: ua.slice(0, 180) };
  }
  async function log(action, kind = null, record_id = null, detail = {}) {
    if (!me) return;
    if (mode === 'server') { try { await sb.rpc('ggr_log', { p_action: action, p_kind: kind, p_record: record_id, p_detail: detail }); } catch (e) {} return; }
    demo.d.logs.unshift({ id: uid(), user_id: me.uid, action, kind, record_id, detail, ip: '시험 모드', device: device().kind, at: now() });
    demo.d.logs = demo.d.logs.slice(0, 3000); demo.flush();
  }
  async function logs() {
    if (mode === 'server') { const r = await sb.from('ggr_logs').select('*').order('at', { ascending: false }).limit(1000); return r.data || []; }
    if (me.role === 'admin') return demo.d.logs;
    return demo.d.logs.filter(l => { const m = cache.members.find(x => x.uid === l.user_id); return m && regionOf(m.store_id) === me.region; });
  }

  // 출퇴근 — 서버 함수가 접속 IP를 직접 읽어 매장 허용 IP와 대조
  async function checkIn(type) {
    const dv = device();
    if (mode === 'server') {
      const r = await sb.rpc('ggr_check_in', { p_type: type, p_device: dv }); if (r.error) err(r.error); return r.data;
    }
    const st = storeOf(me.store_id);
    const ok = !st.ips.length ? null : false; // 시험 모드는 실제 IP를 알 수 없음
    const rec = await save('attend', { status: type === 'in' ? '출근' : '퇴근', ref_date: today(),
      data: { type, ip: '시험 모드', ipOk: ok, device: dv.kind, os: dv.os, time: new Date().toTimeString().slice(0, 5) } });
    return { ok: true, ipOk: ok, record: rec };
  }

  // 첨부 파일 — 서버: 저장공간(ggr-files) / 시험 모드: 작은 이미지만 미리보기용으로 보관
  async function upload(file) {
    const meta = { name: file.name, size: file.size, type: file.type };
    if (mode === 'server') {
      const path = `${me.uid}/${uid()}-${(file.name.replace(/[^\w.\-]/g, '_').replace(/_+/g, '_') || 'file')}`;
      const x = await sb.storage.from('ggr-files').upload(path, file, { contentType: file.type || 'application/octet-stream' }); if (x.error) err(x.error);
      return { ...meta, path };
    }
    if (file.type.startsWith('image/') && file.size < 400000) {
      meta.data = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(file); });
    }
    return meta;
  }
  async function fileUrl(f) {
    if (!f) return '';
    if (f.data) return f.data;
    if (mode === 'server' && f.path) { const r = await sb.storage.from('ggr-files').createSignedUrl(f.path, 600); return r.data && r.data.signedUrl; }
    return '';
  }

  // 지금 접속한 IP (매장 IP 등록용) — 서버 함수가 요청 헤더에서 읽음
  async function myIp() {
    if (mode !== 'server') return '시험 모드에서는 알 수 없음';
    const r = await sb.rpc('ggr_my_ip'); return r.data || '알 수 없음';
  }

  // 관리: 직원·매장·권한
  async function saveMember(m) {
    if (mode === 'server') {
      const x = await sb.from('ggr_members').upsert({ user_id: m.uid, name: m.name, role: m.role, store_id: m.store_id, phone: m.phone || null, active: m.active !== false });
      if (x.error) err(x.error);
    } else {
      const i = cache.members.findIndex(x => x.uid === m.uid);
      if (i >= 0) cache.members[i] = { ...cache.members[i], ...m }; else cache.members.push({ ...m, uid: m.uid || uid() });
      demo.flush();
    }
    await log('직원 정보 변경', null, null, { name: m.name, role: m.role });
  }
  // 직원 자가 가입: 로그인은 됐지만 사내망 미등록인 사람이 이름·매장·가입코드를 넣어 '판매사'로 바로 등록
  async function selfRegister(name, storeId, code = '', phone = '') {
    name = (name || '').trim();
    if (!name) return { error: '이름을 입력해 주세요' };
    const ph = (phone || '').replace(/[^0-9]/g, '');
    if (!/^01\d{8,9}$/.test(ph)) return { error: '휴대폰 번호를 정확히 입력해 주세요(예: 010-1234-5678)' };
    const phFmt = ph.slice(0, 3) + '-' + ph.slice(3, -4) + '-' + ph.slice(-4);
    if (!storeId || !C.STORES.find(s => s.id === storeId)) return { error: '매장을 골라 주세요' };
    if (!(code || '').trim()) return { error: '가입 코드를 입력해 주세요' };
    if (mode === 'server') {
      const r = await sb.rpc('ggr_self_register', { p_name: name, p_store: storeId, p_code: code.trim(), p_phone: phFmt });
      if (r.error) return { error: r.error.message };
      return loadMe();
    }
    // 시험 모드: 데모 계정으로 바로 추가해 흐름만 확인
    const u = uid();
    cache.members.push({ uid: u, name, role: 'staff', store_id: storeId, phone: phFmt, active: true });
    demo.d.meUid = u; demo.flush(); setMe(u);
    return { ok: true };
  }

  // 새 계정 만들기: 아이디·비번·이름·매장·가입코드를 받아 로그인 계정을 만들고 바로 '판매사'로 등록
  //  (로그인 계정이 아예 없는 직원용. 이미 실적관리 계정이 있으면 '로그인'을 쓰면 된다)
  async function signUp(id, pw, name, storeId, code, phone) {
    id = (id || '').trim(); name = (name || '').trim();
    if (!id) return { error: '아이디를 입력해 주세요' };
    if ((pw || '').length < 6) return { error: '비밀번호는 6자 이상으로 해 주세요' };
    if (!name) return { error: '이름을 입력해 주세요' };
    if (!storeId || !C.STORES.find(s => s.id === storeId)) return { error: '매장을 골라 주세요' };
    if (!(code || '').trim()) return { error: '가입 코드를 입력해 주세요' };
    if (!/^01\d{8,9}$/.test((phone || '').replace(/[^0-9]/g, ''))) return { error: '휴대폰 번호를 정확히 입력해 주세요(예: 010-1234-5678)' };
    if (mode !== 'server') return selfRegister(name, storeId, code, phone);   // 시험 모드: 흐름만 확인
    const em = id.includes('@') ? id : 'erp.' + id.toLowerCase() + '@theggeulrim.com';
    const su = await sb.auth.signUp({ email: em, password: pw });
    if (su.error) {
      const m = su.error.message || '';
      if (!/registered|already/i.test(m)) return { error: m };
      // 이미 있는 아이디: 앞서 계정만 만들어지고 직원 등록(가입 코드 등)에서 실패한 경우가 대부분
      //  → 같은 비밀번호면 그 계정으로 이어서 등록한다
      const si = await sb.auth.signInWithPassword({ email: em, password: pw });
      if (si.error) return { error: '이미 쓰고 있는 아이디입니다. 다른 아이디를 쓰거나, 내 아이디면 처음 정한 비밀번호를 그대로 넣어 주세요' };
      const me0 = await sb.rpc('ggr_me');
      if (me0.data && me0.data.role) return loadMe();        // 이미 등록 끝난 계정 → 그냥 로그인
    } else if (!su.data.session) {   // 이메일 확인이 꺼져 있으면 바로 세션 생성됨. 없으면 로그인 시도
      const si = await sb.auth.signInWithPassword({ email: em, password: pw });
      if (si.error) return { error: '계정은 만들었지만 자동 로그인에 실패했습니다. 관리자에게 문의하세요' };
    }
    const r = await selfRegister(name, storeId, code, phone);
    if (r.error) {
      // 직원 등록 실패 → 방금 만든 로그인 계정을 지워 '반쪽 계정'이 남지 않게 함(같은 아이디로 다시 가입 가능)
      //  서버 함수가 본인·미등록·1시간 이내·옛 실적관리 연결 없음일 때만 지움
      let dropped = false;
      try { const d = await sb.rpc('ggr_drop_orphan_self'); dropped = d.data === true; } catch (e) {}
      try { await sb.auth.signOut(); } catch (e) {}
      r.error += dropped ? ' · 고친 뒤 같은 아이디로 다시 누르면 됩니다'
                         : ' · 아이디는 만들어졌으니 고친 뒤 같은 아이디·비밀번호로 다시 누르면 됩니다';
    }
    return r;
  }
  async function saveStore(s) {
    if (mode === 'server') { const x = await sb.from('ggr_stores').upsert(s); if (x.error) err(x.error); }
    else { const i = cache.stores.findIndex(x => x.id === s.id); if (i >= 0) cache.stores[i] = s; else cache.stores.push(s); demo.flush(); }
    await log('매장 정보 변경', null, null, { store: s.name, ips: s.ips });
  }
  async function savePerms(p) {
    cache.perms = p;
    if (mode === 'server') { const x = await sb.from('ggr_settings').upsert({ key: 'perms', data: p }); if (x.error) err(x.error); }
    else { demo.d.perms = p; demo.flush(); }
    await log('메뉴 권한 변경');
  }
  // 카테고리(메뉴 그룹) 순서 — 관리자가 '직원·권한 > 카테고리 순서'에서 바꾼 배열을 저장
  async function saveMenuOrder(arr) {
    cache.menu = arr;
    if (mode === 'server') { const x = await sb.from('ggr_settings').upsert({ key: 'menu', data: arr }); if (x.error) err(x.error); }
    else { demo.d.menu = arr; demo.flush(); }
    await log('카테고리 순서 변경', null, null, { order: arr });
  }
  // ── 모델 목록 관리 ─────────────────────────────
  // catalog.js(LG 기본 목록)에 관리자가 숨긴 코드·직접 추가한 모델을 얹어 쓴다
  //  { hidden:['SM-...',...], added:[{c:코드,n:이름},...] }  → key 'models' 로 공유 저장
  function modelOverrides() { return cache.models || { hidden: [], added: [] }; }
  // 판매 입력에서 실제로 쓰는 활성 모델 목록(숨김 제외 + 직접 추가 포함)
  function modelCatalog() {
    const base = window.LG_MODELS || [];
    const ov = modelOverrides(), hidden = new Set(ov.hidden || []);
    const out = base.filter(m => !hidden.has(m.c));
    (ov.added || []).forEach(a => { if (a && a.c && !out.some(m => m.c === a.c)) out.push({ c: a.c, n: a.n, k: a.k || 'custom', m: a.m || 'custom', custom: true }); });
    return out;
  }
  // 모델 묶음(판매 입력 선택칸·모델 관리 공통) — 매장에서 고르는 순서
  const isPhone = m => ['5g-phone', '4g-phone', 'phone'].includes(m.k);
  const MODEL_GROUPS = [
    { key: 'samsung-phone', label: '삼성폰', test: m => isPhone(m) && m.m === 'samsung' },
    { key: 'iphone', label: '아이폰', test: m => isPhone(m) && m.m === 'apple' },
    { key: 'etc-phone', label: '기타폰', test: m => isPhone(m) && m.m === 'etc' },
    { key: 'tablet', label: '태블릿', test: m => m.k === 'tablet' },
    { key: 'watch', label: '워치', test: m => m.k === 'watch' },
    { key: 'notebook', label: '노트북', test: m => m.k === 'notebook' },
    { key: 'custom', label: '제조사 미지정', test: m => m.m === 'custom' || m.k === 'custom' },
    { key: 'etc', label: '기타', test: () => true },
  ];
  const modelGroupOf = m => (MODEL_GROUPS.find(g => g.test(m)) || MODEL_GROUPS[MODEL_GROUPS.length - 1]).key;
  async function saveModelOverrides(ov) {
    const clean = { hidden: [...new Set((ov.hidden || []).filter(Boolean))], added: (ov.added || []).filter(a => a && a.c && a.n) };
    cache.models = clean;
    if (mode === 'server') { const x = await sb.from('ggr_settings').upsert({ key: 'models', data: clean }); if (x.error) err(x.error); }
    else { demo.d.models = clean; demo.flush(); }
    await log('모델 목록 변경', null, null, { hidden: clean.hidden.length, added: clean.added.length });
  }

  // 시험 모드 전용
  function switchUser(u) { if (mode !== 'demo') return; demo.d.meUid = u; demo.flush(); setMe(u); }
  function clearSamples() { demo.d.records = demo.d.records.filter(r => !r.sample); demo.flush(); }
  function resetDemo() { localStorage.removeItem(LS); location.reload(); }

  // ── 할 일(요금제 변경 93일·181일 + 기타 약속) ─────────
  // 판매건에서 바로 계산. 전 직원이 보고 누구든 완료 처리 가능(서버는 ggr_todos·ggr_todo_done 함수)
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); const y = new Date(x - x.getTimezoneOffset() * 60000); return y.toISOString().slice(0, 10); };
  function todosOf(r) {
    const d = r.data || {}, done = d.done || {}, out = [];
    if (r.status !== '개통' || !r.ref_date) return out;
    const base = { sale: r.id, cust: d.cust || '', phone: d.phone || '', model: d.model || '', owner: r.owner, store_id: r.store_id, opened: r.ref_date };
    Object.entries(C.TODO_DAYS).forEach(([k, n]) => {
      if (d[k]) out.push({ ...base, key: k, date: addDays(r.ref_date, n), title: `${n === 93 ? '3개월' : '6개월'} 요금제 변경 → ${d[k]}`, done: done[k] || null });
    });
    (d.promises || []).forEach((p, i) => {
      if (p && p.date && p.what) out.push({ ...base, key: 'e' + i, date: p.date, title: p.what, done: done['e' + i] || null });
    });
    return out;
  }
  async function todos() {
    if (mode === 'server') {
      const r = await sb.rpc('ggr_todos'); if (r.error) err(r.error);
      return (r.data || []).flatMap(x => todosOf(fromRow(x)));
    }
    return demo.d.records.filter(r => r.kind === 'sale').flatMap(todosOf);   // 전원 공개
  }
  async function todoDone(saleId, key, on) {
    if (mode === 'server') {
      const r = await sb.rpc('ggr_todo_done', { p_sale: saleId, p_key: key, p_done: on }); if (r.error) err(r.error);
    } else {
      const r = demo.d.records.find(x => x.id === saleId); if (!r) throw new Error('판매건을 찾을 수 없습니다');
      r.data.done = { ...(r.data.done || {}) };
      if (on) r.data.done[key] = { at: now(), by: me.uid }; else delete r.data.done[key];
      r.history = [...(r.history || []), { at: now(), by: me.uid, act: on ? '할 일 완료' : '할 일 완료 취소', comment: key }];
      demo.flush();
    }
    await log(on ? '할 일 완료' : '할 일 완료 취소', 'sale', saleId, { key });
  }

  // 중고폰 주간 점검: 수거(수거일) / 미수거 — 점검 이력은 data.checks, 처리 이력은 history
  async function usedCheck(id, result, date = '', memo = '') {
    if (!['수거', '미수거'].includes(result)) throw new Error('점검 결과가 올바르지 않습니다');
    if (result === '수거' && !date) throw new Error('수거일을 골라 주세요');
    if (mode === 'server') {
      const x = await sb.rpc('ggr_used_check', { p_id: id, p_result: result, p_date: date || null, p_memo: memo }); if (x.error) err(x.error);
      return fromRow(x.data);   // 활동 기록은 서버 함수가 남김
    }
    const r = await get(id); if (!r) throw new Error('기록을 찾을 수 없습니다');
    r.data = { ...r.data, checks: [...(r.data.checks || []), { at: now(), by: me.uid, result, date, memo }] };
    if (result === '수거') { r.status = '수거'; r.data.got_date = date; }
    r.history = [...(r.history || []), { at: now(), by: me.uid, act: '중고폰 점검', status: result, comment: [date && '수거일 ' + date, memo].filter(Boolean).join(' · ') }];
    r.updated_at = now();
    demo.flush();
    await log('중고폰 점검', 'used', id, { status: result, comment: memo, title: summary(r) });
    return r;
  }

  // 실적·오비 랭킹 집계(이번 달) — 홈 랭킹과 OB방에서 사용
  // 전 직원을 대상으로 한 순위표(고객 개인정보가 아닌 건수만). 서버는 ggr_perf 함수가 같은 값을 돌려줌
  async function perf(month) {
    month = month || today().slice(0, 7);
    if (mode === 'server') {
      const r = await sb.rpc('ggr_perf', { p_month: month });
      if (r.error) err(r.error);
      return r.data || [];
    }
    const by = {};
    cache.members.filter(m => m.active !== false).forEach(m => {
      by[m.uid] = { uid: m.uid, name: m.name, store_id: m.store_id, region: regionOf(m.store_id),
        saleOk: 0, saleOb: 0, salePts: 0, obTotal: 0, obOk: 0, obBad: 0, obSuccess: 0, days: {} };
    });
    demo.d.records.forEach(r => {
      const u = by[r.owner]; if (!u) return;
      const ym = (r.ref_date || UI_localDate(r.created_at)).slice(0, 7);
      if (ym !== month) return;
      if (r.kind === 'sale' && r.status === '개통') { u.saleOk++; u.salePts += salePoints(r); if (r.data && r.data.from_ob) u.saleOb++; }
      if (r.kind === 'ob') {
        u.obTotal++;
        const day = (r.ref_date || UI_localDate(r.created_at)).slice(0, 10);
        u.days[day] = u.days[day] || { t: 0, ok: 0 };
        u.days[day].t++;
        if (r.status === '정상오비') { u.obOk++; u.days[day].ok++; if (r.data && r.data.success) u.obSuccess++; }
        else if (r.status === '비정상오비') u.obBad++;
      }
    });
    return Object.values(by);
  }
  const UI_localDate = iso => { if (!iso) return ''; const d = new Date(iso); const z = new Date(d - d.getTimezoneOffset() * 60000); return z.toISOString(); };

  // 배틀 집계용 — 기간 내 전 매장 개통건을 매장·모델별 건수로만 돌려줌(고객 개인정보 없음)
  // 서버: ggr_battle 함수가 RLS를 넘어 전 매장을 집계(개통일 ref_date 기준). 시험 모드: 데모 기록 직접 집계
  async function battleSales(from, to) {
    if (mode === 'server') {
      const r = await sb.rpc('ggr_battle', { p_from: from, p_to: to });
      if (r.error) err(r.error);
      return r.data || [];
    }
    const agg = {};
    demo.d.records.forEach(r => {
      if (r.kind !== 'sale' || r.status !== '개통') return;
      const d = (r.ref_date || UI_localDate(r.created_at)).slice(0, 10);
      if (!d || d < from || d > to) return;
      const model = (r.data && r.data.model) || '';
      const key = r.store_id + '|' + model;
      agg[key] = agg[key] || { store_id: r.store_id, model, n: 0 };
      agg[key].n++;
    });
    return Object.values(agg);
  }

  // 판매건 1건의 적립 포인트 — 가입한 부가서비스 + 전략 요금제의 포인트 합(config.js POINTS)
  function salePoints(r) {
    const d = (r && r.data) || {}; let p = 0;
    [...(d.addons || []), ...(d.splans || [])].forEach(n => { p += (C.POINTS && C.POINTS[n]) || 0; });
    return Math.round(p * 10) / 10;
  }

  // 기록 한 줄 요약(로그·연결 표시용)
  function summary(r) {
    const d = r.data || {};
    const amt = d.amount ? Number(d.amount).toLocaleString('ko-KR') + '원' : '';
    return d.title || [d.cust, d.model, d.cat, d.what, amt].filter(Boolean).join(' · ') || r.ref_date || '';
  }

  return {
    init, login, logout, list, listMany, get, save, flush, remove, setStatus, usedCheck, comments, addComment,
    reads, myReads, markRead, log, logs, checkIn, myIp, upload, fileUrl, saveMember, saveStore, savePerms, saveMenuOrder,
    modelCatalog, modelOverrides, saveModelOverrides, MODEL_GROUPS, modelGroupOf,
    selfRegister, signUp, switchUser, clearSamples, resetDemo, summary, salePoints, today, device, todos, todosOf, todoDone, addDays, perf, battleSales,
    canSee, canWrite, canApprove, canReadSecret, seesAll, isFull, modOf, storeOf, regionOf,
    get mode() { return mode; }, get me() { return me; },
    get stores() { return cache.stores; }, get members() { return cache.members; }, get perms() { return cache.perms; }, get menuOrder() { return cache.menu; },
    memberName: u => (cache.members.find(m => m.uid === u) || {}).name || '알 수 없음',
  };
})();
