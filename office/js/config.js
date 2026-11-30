// 더끌림 사내망 — 설정(메뉴·권한·매장·화면 항목)
// 화면을 늘리거나 항목을 바꿀 땐 이 파일만 고치면 됨
window.CFG = (() => {
  // 서버 연결: 기존 온라인팀 실적관리와 같은 Supabase 프로젝트·같은 로그인 계정
  const SERVER = {
    url: 'https://pqgkcrxmxmwxziqbafeb.supabase.co',
    key: 'sb_publishable_1w8vfDBJTNh_6QheCX2_Bw_C9Lep6zR',
    storageKey: 'ggr-erp-auth',      // 실적관리와 같은 키 → 같은 주소(theggeulrim.com)면 로그인 한 번으로 둘 다
    enabled: true                    // 2026-11-30 서버 가동(theggeulrim.com/office/). 시험 모드로 되돌리려면 false
  };

  // 권한 3단계
  const ROLES = {
    admin:   { name: '관리자', desc: '전체 매장·전체 메뉴' },
    manager: { name: '점장·팀장', desc: '내 지역 매장 열람·승인' },
    staff:   { name: '판매사', desc: '내 건만 등록·열람' }
  };

  // 매장 (11/07 조직 기준) — IP 허용 목록은 관리 > 매장·IP에서 입력
  const STORES = [
    ['s01','남부','신림역'],['s02','남부','봉천'],['s03','남부','낙성대입구역'],['s04','남부','사당'],
    ['s05','남부','대림9번출구'],['s06','남부','대림11번출구'],['s07','남부','대림공원'],['s08','남부','남문시장'],
    ['s09','남부','난곡'],['s10','남부','남현'],
    ['s11','수원','범계1호'],['s12','수원','범계2호'],['s13','수원','호계사거리'],['s14','수원','수원TG'],
    ['s15','수원','평촌학원가'],['s16','수원','안양일번가'],['s17','수원','관양시장'],['s18','수원','비산이마트'],['s19','수원','칠보마을'],
    ['s20','ND','가산오거리'],['s21','ND','영등포구청'],['s22','ND','문래힐스테이트'],
    ['s23','강서','강서구청'],['s24','강서','증미산'],
    ['s25','온라인','온라인팀']
  ].map(([id, region, name], i) => ({ id, region, name, ips: [], ord: i }));
  const REGIONS = ['남부','수원','ND','강서','온라인'];

  // 자주 쓰는 선택지
  const O = {
    type: ['번호이동','기기변경','신규','2nd'],
    yesno: ['예','아니오'],
    payWay: ['현금','계좌이체','카드 결제 대행','기타'],
  };

  // 부가서비스 목록 — 팀장님이 목록 주시면 여기만 바꾸면 됨. 화면에서 직접 추가도 가능
  const ADDONS = ['휴대폰 보험'];
  // 요금제 추천 목록 — 비어 있으면 그동안 입력된 요금제 이름을 추천으로 보여줌
  const PLANS = [];
  // 할 일 날짜 기준(개통일로부터)
  const TODO_DAYS = { plan3: 93, plan6: 181 };

  // ── 화면(메뉴) 정의 ─────────────────────────────
  // view: 'records'(공통 목록·등록 화면) 또는 전용 화면 이름
  // scope: own(내 건) / store(우리 매장) / all(전체 공개 — 공지 등)
  // 권한 roles: 메뉴를 볼 수 있는 권한, write: 등록 가능한 권한
  const F = (k, label, type = 'text', o = {}) => ({ k, label, type, ...o });

  const MODULES = [
    { id: 'home', group: '', title: '홈', icon: 'home', view: 'home', roles: ['admin','manager','staff'] },

    // 영업
    { id: 'crm', group: '영업', title: '판매 입력', icon: 'book', view: 'records', kind: 'sale', mine: true, launch: true,
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'own',
      desc: '내가 판 건만 보이고 입력합니다. 3개월(93일)·6개월(181일) 뒤 요금제 변경과 기타 약속은 날짜가 되면 할 일로 올라옵니다.',
      statuses: ['개통','개통취소'],
      fields: [
        F('_s1','기본 정보','section'),
        F('ref_date','개통일','date',{req:1}), F('cust','고객명','text',{req:1}), F('phone','전화번호','phone'),
        F('type','가입유형','select',{opts:O.type,req:1}), F('model','모델','text',{req:1}), F('plan','개통 요금제','plan'),
        F('daenap','대납 금액','money'),
        F('_s2','부가서비스','section'),
        F('addons','가입한 부가서비스(여러 개 선택)','multi',{opts:ADDONS,wide:1}),
        F('_sob','오비콜 실적','section'),
        F('from_ob','오비콜로 성사된 개통입니다','check',{wide:1}),
        F('_s3','중고폰 반납','section'),
        F('used_model','반납 기종','text'), F('used_cond','반납 폰 상태','text',{ph:'예: 액정 깨짐, 배터리 80%'}),
        F('_s4','고객 약속','section'),
        F('plan3','3개월 뒤 변경할 요금제','plan',{after:93}), F('plan6','6개월 뒤 변경할 요금제','plan',{after:181}),
        F('promises','기타 약속(날짜별)','promises',{wide:1}),
        F('memo','메모','textarea',{wide:1})
      ],
      cols: ['ref_date','cust','type','model','plan','addons','daenap','status'],
      links: ['happycall'] },

    { id: 'sales', group: '영업', title: '전체 판매 현황', icon: 'list', view: 'salesAll', kind: 'sale', launch: true,
      roles: ['admin','manager'],
      desc: '전체 판매건을 한 화면에서 봅니다. 점장은 자기 지역, 관리자는 전 매장.' },

    { id: 'todo', group: '영업', title: '오늘의 할 일', icon: 'calendar', view: 'todo', launch: true, roles: ['admin','manager','staff'],
      desc: '요금제 변경(93일·181일)과 기타 약속 날짜를 달력으로. 전 직원이 보고 누구든 처리할 수 있습니다.' },

    { id: 'happycall', group: '영업', title: '해피콜', icon: 'phone', view: 'records', kind: 'happycall', launch: true,
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'own',
      desc: '판매사가 고객 동의 후 직접 녹음한 고지 파일·가입증서를 올리고, 약속 내용이 시스템과 맞는지 확인.',
      statuses: ['확인 대기','일치','불일치'],
      fields: [
        F('sale','연결 판매건','sale',{req:1}), F('ref_date','통화·고지일','date',{req:1}),
        F('rec','녹취 파일','file',{accept:'audio/*'}), F('cert','가입증서','file',{accept:'image/*,application/pdf'}),
        F('promised','고객에게 고지한 내용','textarea',{wide:1}), F('daenap','대납 기록','money'),
        F('ai','AI 통화 분석','note',{text:'녹취를 올리면 AI가 약속·금액을 뽑아 판매일보와 대조 (다음 단계)'})
      ],
      cols: ['ref_date','_sale','daenap','_owner','_store','status'], approver: true },

    { id: 'ob', group: '영업', title: 'OB방', icon: 'target', view: 'ob', kind: 'ob', launch: true,
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'own',
      desc: '고객에게 거는 영업 전화(오비콜) 상담을 녹취와 함께 등록합니다. AI가 통화 조건에 맞는지 1차로 판정해 정상오비·비정상오비로 나눕니다. 전 직원 하루 5건(인정 기준) 이상이 목표이며, 실적을 만든 성공건은 따로 표시합니다.',
      statuses: ['분석 대기','정상오비','비정상오비'],
      fields: [
        F('ref_date','통화일','date',{req:1}),
        F('cust','고객명','text'), F('phone','고객 전화번호','phone',{req:1}),
        F('secs','통화시간(초)','num',{req:1,ph:'예: 95'}),
        F('rec','상담 녹취 파일','file',{accept:'audio/*',req:1}),
        F('calllog','통화 이력 캡처','file',{accept:'image/*',req:1}),
        F('summary','상담 내용 요약(실제 안내·상담한 내용)','textarea',{wide:1,req:1,ph:'예: S26 번호이동 요금제·공시지원금 안내, 내일 방문 상담 약속'}),
        F('success','실적 창출 성공건(개통으로 이어짐)','check',{wide:1}),
        F('sale','연결 판매건(성공 시 선택)','sale'),
        F('memo','메모','textarea',{wide:1}),
      ],
      cols: ['ref_date','cust','phone','secs','success','_owner','status'] },

    { id: 'daenap', group: '영업', title: '대납 관리', icon: 'won', view: 'records', kind: 'daenap',
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'own',
      desc: '대납(지원금) 지급 요청·승인·지급 완료를 건별로 관리. 승인은 업무요청과 연결.',
      statuses: ['승인 대기','승인','지급 완료','반려'],
      fields: [
        F('sale','연결 판매건','sale',{req:1}), F('amount','대납 금액','money',{req:1}), F('way','지급 방법','select',{opts:O.payWay}),
        F('ref_date','지급 예정일','date'), F('account','받는 사람(이름만)','text'), F('memo','메모','textarea',{wide:1})
      ],
      cols: ['ref_date','_sale','amount','way','_owner','_store','status'], approver: true },

    { id: 'used', group: '영업', title: '중고폰 관리', icon: 'recycle', view: 'used', kind: 'used',
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'store',
      desc: '판매 입력에 반납 기종을 적으면 자동으로 넘어옵니다. 담당 관리자가 주 1회 수거·미수거를 점검합니다.',
      statuses: ['미수거','수거','정산 완료','판매건 불일치'],
      fields: [
        F('sale','연결 판매건','sale'), F('model','반납 기종','text',{req:1}), F('cond','폰 상태','text',{ph:'예: 액정 깨짐, 배터리 80%'}),
        F('cat','구분','select',{opts:['보상기변 반납','중고폰 매각']}), F('serial','일련번호(IMEI)','text'),
        F('ref_date','개통일','date',{req:1}), F('got_date','수거일','date'), F('photo','사진','file',{accept:'image/*'}),
        F('memo','메모','textarea',{wide:1})
      ],
      cols: ['ref_date','model','cond','got_date','_sale','_store','status'] },

    // 재고
    { id: 'stock', group: '재고', title: '재고 현황', icon: 'box', view: 'records', kind: 'stock',
      roles: ['admin','manager','staff'], write: ['admin','manager'], scope: 'store',
      desc: '매장별 단말 재고. 일련번호로 어느 매장에 있는지 바로 조회.',
      statuses: ['보유','판매','이동 중','반품'],
      fields: [
        F('model','모델','text',{req:1}), F('color','색상','text'), F('cap','용량','text'),
        F('serial','일련번호','text',{req:1}), F('ref_date','입고일','date'), F('memo','메모','textarea',{wide:1})
      ],
      cols: ['model','color','cap','serial','ref_date','_store','status'] },

    { id: 'stockcheck', group: '재고', title: '재고 실사', icon: 'clipboard', view: 'records', kind: 'stockcheck',
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'store',
      desc: '매장 재고를 사진·일련번호로 실사하고 관리자가 서명으로 확인.',
      statuses: ['서명 대기','확인 완료','차이 있음'],
      fields: [
        F('ref_date','실사일','date',{req:1}), F('count','실사 수량','num',{req:1}),
        F('serials','일련번호 목록(한 줄에 하나)','textarea',{wide:1}), F('photo','진열·재고 사진','file',{accept:'image/*'}),
        F('sign','관리자 서명','sign',{wide:1})
      ],
      cols: ['ref_date','count','_owner','_store','status'], approver: true },

    // 결재
    { id: 'request', group: '결재', title: '업무요청', icon: 'inbox', view: 'records', kind: 'request', launch: true,
      roles: ['admin','manager','staff'], write: ['admin','manager','staff'], scope: 'own',
      desc: '대납 승인·개통 취소처럼 승인이 필요한 일을 요청. 점장·관리자가 승인함에서 처리.',
      statuses: ['승인 대기','승인','반려'],
      fields: [
        F('cat','요청 종류','select',{opts:['대납 승인','개통 취소','단가 예외','재고 이동','기타'],req:1}),
        F('sale','연결 판매건','sale'), F('title','제목','text',{req:1,wide:1}), F('body','내용','textarea',{req:1,wide:1}),
        F('amount','관련 금액','money'), F('file','첨부','file')
      ],
      cols: ['created','cat','title','amount','_owner','_store','status'], approver: true },

    { id: 'approvals', group: '결재', title: '승인함', icon: 'check', view: 'approvals', launch: true, roles: ['admin','manager'] },

    // 인사
    { id: 'attend', group: '인사', title: '출퇴근', icon: 'clock', view: 'attend', launch: true, roles: ['admin','manager','staff'] },

    { id: 'leave', group: '인사', title: '근무표', icon: 'calendar', view: 'schedule', kind: 'leave', launch: true,
      roles: ['admin','manager','staff'], write: ['admin','manager'], scope: 'store',
      desc: '매장별 달력으로 그날 근무 인원과 휴무 인원을 봅니다. 휴무는 점장·관리자가 직원·날짜별로 직접 지정하고, 근무 인원은 매장 직원 중 그날 휴무가 아닌 사람으로 자동 계산됩니다.',
      leaveCats: ['정기 휴무','연차','오전 반차','오후 반차','병가','기타'] },

    // 소통
    { id: 'notice', group: '소통', title: '공지사항', icon: 'megaphone', view: 'board', kind: 'notice', launch: true,
      roles: ['admin','manager','staff'], write: ['admin','manager'],
      desc: '관리자가 올린 공지·정책을 누가 읽었는지 확인.' },
    { id: 'policyboard', group: '소통', title: '정책 게시판', icon: 'file', view: 'board', kind: 'policyboard',
      roles: ['admin','manager','staff'], write: ['admin'],
      desc: '정책서·단가 변경 안내를 올리는 곳. 읽음 확인 포함.' },
    { id: 'bot', group: '소통', title: '카톡 명령어', icon: 'chat', view: 'bot', roles: ['admin'] },

    // 정산
    { id: 'pay', group: '정산', title: '수수료·급여', icon: 'wallet', view: 'pay', roles: ['admin','manager','staff'] },

    // 관리 — adminLaunch:true → 런칭 때 직원·점장에겐 숨기고 관리자에게만 보임(셋업용)
    { id: 'people', group: '관리', title: '직원·권한', icon: 'users', view: 'people', roles: ['admin'], adminLaunch: true },
    { id: 'stores', group: '관리', title: '매장·IP 허용', icon: 'shop', view: 'stores', roles: ['admin'], adminLaunch: true },
    { id: 'logs', group: '관리', title: '활동 기록', icon: 'list', view: 'logs', roles: ['admin','manager'], adminLaunch: true },
    { id: 'import', group: '관리', title: '전산 자료 올리기', icon: 'upload', view: 'import', roles: ['admin'], adminLaunch: true },
  ];

  // 바로가기(이미 쓰고 있는 도구) — 비어 있으면 메뉴에 '바로가기'가 안 보임
  const TOOLS = [];

  // 판매 1건 뒤에 남는 후속 업무 — 끝난 상태가 아니면 '남은 일'로 셈
  // (런칭 세트에서 대납·중고폰은 숨김 → 해피콜만 남김. 다시 켤 때 아래에 줄 추가)
  const FOLLOW = [
    { mod: 'happycall', done: ['일치','불일치'] },
  ];

  return { SERVER, ROLES, STORES, REGIONS, MODULES, TOOLS, FOLLOW, ADDONS, PLANS, TODO_DAYS };
})();
