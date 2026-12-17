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

  // 권한 6단계 (키는 그대로 두고 이름만 바뀔 수 있음. 데이터 범위는 store.js·SQL 에서 같은 규칙으로 막음)
  //  대표·관리자 = 전 매장·전체 메뉴·관리 설정  /  이사 = 전 매장 열람·승인
  //  팀장 = 내 지역 매장  /  점장 = 내 매장  /  판매사 = 내 건만
  const ROLES = {
    ceo:      { name: '대표',   desc: '전 매장·전체 메뉴·관리 설정' },
    admin:    { name: '관리자', desc: '전 매장·전체 메뉴·관리 설정' },
    director: { name: '이사',   desc: '전 매장 열람·승인' },
    manager:  { name: '팀장',   desc: '내 지역 매장 열람·승인' },
    store:    { name: '점장',   desc: '내 매장 열람' },
    staff:    { name: '판매사', desc: '내 건만 등록·열람' }
  };
  // 메뉴 기본 노출 묶음 — 관리자가 '직원·권한 > 메뉴별 권한'에서 역할별로 켜고 끌 수 있음
  const R_ALL   = ['ceo', 'admin', 'director', 'manager', 'store', 'staff']; // 전원
  const R_MGR   = ['ceo', 'admin', 'director', 'manager', 'store'];          // 승인·관리급(판매사 제외)
  const R_ADMIN = ['ceo', 'admin'];                                          // 대표·관리자만
  const R_APPR  = ['ceo', 'admin', 'director', 'manager'];                    // 승인함(12/1 팀장 이상)

  // 매장 (11/30 네이버 스마트플레이스 상호 기준) — IP 허용 목록은 관리 > 매장·IP에서 입력
  const STORES = [
    ['s01','남부','신림동_신림역점'],['s02','남부','행운동_봉천로사거리점'],['s03','남부','인헌동_낙성대입구역점'],['s04','남부','사당동_사당점'],
    ['s05','남부','대림3동_대림역9번출구점'],['s06','남부','대림동_대림역11번출구점'],['s07','남부','대림동_대림공원사거리점'],['s08','남부','독산동_남문시장점'],
    ['s09','남부','난곡동_난곡점'],['s10','남부','남현동_관악점'],
    ['s11','수원','호계동_범계역점'],['s12','수원','범계동_범계점'],['s13','수원','호계동_호계사거리점'],['s14','수원','수원역_TG'],
    ['s15','수원','호계동_평촌학원가점'],['s16','수원','안양동_안양신한은행점'],['s17','수원','관양1동_관양시장입구점'],['s18','수원','비산동_비산이마트점'],['s19','수원','금곡동_칠보마을점'],
    ['s20','ND','가산동_디지털단지오거리점'],['s21','ND','당산동_영등포구청점'],['s22','ND','문래동_문래힐스테이트점'],
    ['s23','강서','화곡동_강서구청점'],['s24','강서','염창동_증미산점'],
    ['s25','온라인','온라인팀']
  ].map(([id, region, name], i) => ({ id, region, name, ips: [], ord: i }));
  const REGIONS = ['남부','수원','ND','강서','온라인'];

  // 카테고리(메뉴 그룹) 기본 순서 — '홈'은 항상 맨 위. 관리자가 '직원·권한 > 카테고리 순서'에서 바꾸면 그 순서로 보임
  const GROUP_ORDER = ['소통','영업','재고','인사','정산','관리'];

  // 자주 쓰는 선택지
  const O = {
    type: ['번호이동','기기변경','신규','2nd'],
    yesno: ['예','아니오'],
    payWay: ['현금','계좌이체','카드 결제 대행','기타'],
  };

  // ── 전략 상품(서비스) List — 26년 11월(261101) 기준. 판매건 포인트 적립의 근거 ──
  // {n:이름, p:포인트, c:상품코드, note:비고}. 목록·포인트가 바뀌면 여기만 고치면 됨.
  // 부가서비스 — 단말보험류(휴대폰 보험)는 제외. 판매건에서 '가입한 부가서비스'로 선택·적립
  const PT_ADDONS = [
    { n: '교보문고 sam+구글 원', p: 1, c: 'LRZ1007311' },
    { n: '폰교체슬림', p: 0.2, c: '' },
    { n: '폰교체패스', p: 0.8, c: '' },
    { n: '폰안심패스(슬림형 제외)', p: 0.8, c: '' },
    { n: '벨링모아A', p: 0.3, c: 'LRZ0001764' },
    { n: '벨링모아B', p: 0.3, c: 'LRZ0003993' },
    { n: '벨링모아A+AI보이스링(인사말)', p: 0.3, c: 'LRZ1003226' },
    { n: '벨링모아A+AI보이스링 캐릭터플러스', p: 0.5, c: 'LRZ1003228' },
    { n: 'V컬러링 기본', p: 0.3, c: 'LRZ0002150' },
    { n: 'V컬러링 음악감상 플러스', p: 0.3, c: 'LRZ1005266' },
    { n: 'V컬러링 음악감상 플러스+벨링콘텐츠팩', p: 1, c: 'LRZ1007093' },
    { n: 'V프로필', p: 0.3, c: 'LRZ1005368' },
    { n: '통화편의팩', p: 0.6, c: 'LRZ1007515' },
    { n: '듀얼넘버 온앤오프', p: 0.3, c: 'LRZ1000655' },
    { n: '지정번호필터링', p: 0.2, c: 'LRZ0000815' },
    { n: '통화가능안내', p: 0.1, c: 'LRZ0002941' },
    { n: '대명U라이프', p: 2, c: '' },
  ];
  // 요금제 — '요금제'로 분류된 전략 요금제. 포인트 적립 대상(비고는 월말 기준 지급 조건)
  const PT_PLANS = [
    { n: '티빙 플러스플랜130', p: 0.5, c: 'LPZ1005054 외' },
    { n: '티빙 플러스플랜125', p: 0.5, c: 'LPZ1008613' },
    { n: '티빙 플러스플랜115', p: 0.5, c: 'LPZ1005055 외' },
    { n: '티빙 플러스플랜105', p: 0.5, c: 'LPZ1005056 외' },
    { n: '(티빙) 5G 프리미어 레귤러', p: 0.5, c: 'LPZ0001036' },
    { n: '(티빙) LTE 프리미어 플러스', p: 0.5, c: 'LPZ1000609 외' },
    { n: '데일리 플러스플랜130', p: 0.5, c: 'LPZ1003917 외' },
    { n: '데일리 플러스플랜115', p: 0.5, c: 'LPZ1003918 외' },
    { n: '데일리 플러스플랜105', p: 0.5, c: 'LPZ1003919 외' },
    { n: '(멀티팩) LTE 프리미어 플러스', p: 0.5, c: 'LPZ1003920 외' },
    { n: '삼성디바이스 플러스플랜130', p: 0.5, c: 'LPZ1004444', note: '월말 기준 연결형장비 등록 건만 지급' },
    { n: '삼성디바이스 플러스플랜115', p: 0.5, c: 'LPZ1004445', note: '월말 기준 연결형장비 등록 건만 지급' },
    { n: '삼성디바이스 플러스플랜105', p: 0.5, c: 'LPZ1004446', note: '월말 기준 연결형장비 등록 건만 지급' },
    { n: '우리집지킴이도어캠 플러스플랜130', p: 0.5, c: 'LPZ1004598', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집지킴이도어캠 플러스플랜115', p: 0.5, c: 'LPZ1004599', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집지킴이Easy2+ 플러스플랜130', p: 0.5, c: 'LPZ1003399', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집지킴이Easy2+ 플러스플랜115', p: 0.5, c: 'LPZ1003400', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집지킴이Easy2+ 플러스플랜105', p: 0.5, c: 'LPZ1003401', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '(우리집지킴이 Easy2+)LTE 프리미어 플러스', p: 0.5, c: 'LPZ1003402', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집돌봄이Kids 플러스플랜130', p: 0.5, c: 'LPZ1004594', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집돌봄이Kids 플러스플랜115', p: 0.5, c: 'LPZ1004595', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
    { n: '우리집돌봄이Kids 플러스플랜105', p: 0.5, c: 'LPZ1004597', note: '월말 기준 스마트홈 개통 완료 건만 지급' },
  ];
  const ONLINE_CH = ['모요', '핫딜', '매장 판매 (실적관리에 안 올림)'];   // 모요·핫딜만 실적관리로 넘어감
  const ONLINE_REGIONS = ['남부', '수원', '강서'];                          // 실적관리 개통 지역과 같은 값
  const ADDONS = PT_ADDONS.map(x => x.n);           // 부가서비스 선택 목록(화면에서 직접 추가도 가능)
  const PLANS = PT_PLANS.map(x => x.n);             // 전략 요금제 선택 목록
  const POINTS = {};                                 // 이름 → 포인트(부가서비스·전략 요금제 공통)
  [...PT_ADDONS, ...PT_PLANS].forEach(x => { POINTS[x.n] = x.p; });
  const CONTRACTS = ['공시지원금', '선택약정할인'];    // 약정 유형
  // 할 일 날짜 기준(개통일로부터)
  const TODO_DAYS = { plan3: 93, plan6: 181 };

  // ── 화면(메뉴) 정의 ─────────────────────────────
  // view: 'records'(공통 목록·등록 화면) 또는 전용 화면 이름
  // scope: own(내 건) / store(우리 매장) / all(전체 공개 — 공지 등)
  // 권한 roles: 메뉴를 볼 수 있는 권한, write: 등록 가능한 권한
  const F = (k, label, type = 'text', o = {}) => ({ k, label, type, ...o });

  const MODULES = [
    { id: 'home', group: '', title: '홈', icon: 'home', view: 'home', roles: R_ALL },

    // 영업
    { id: 'crm', group: '영업', title: '판매 입력', icon: 'book', view: 'records', kind: 'sale', mine: true, launch: true,
      roles: R_ALL, write: R_ALL, scope: 'own',
      desc: '내가 판 건만 보이고 입력합니다. 3개월(93일)·6개월(181일) 뒤 요금제 변경과 기타 약속은 날짜가 되면 할 일로 올라옵니다.',
      statuses: ['개통','개통취소'],
      fields: [
        F('_s1','기본 정보','section'),
        F('ref_date','개통일','date',{req:1}), F('cust','고객명','text',{req:1}), F('phone','전화번호','phone'),
        F('type','가입유형','select',{opts:O.type,req:1}), F('model','모델','model',{req:1}), F('plan','개통 요금제','plan'),
        F('contract','약정 유형','select',{opts:CONTRACTS}),
        // 12/2 온라인팀 실적관리 자동 연동 — 실적관리와 연결된 직원(온라인팀)에게만 보임. 모요·핫딜을 고르면 실적관리 판매건으로 자동 등록
        F('_son','온라인 실적 (실적관리 자동 등록)','section',{online:1}),
        F('channel','판매경로','select',{opts:ONLINE_CH,req:1,online:1}), F('region','개통 지역','select',{opts:ONLINE_REGIONS,online:1}),
        F('id_open','신분증 개통 (번호이동만)','check',{online:1}), F('ins','보험 가입','check',{online:1}),
        F('gwatch','갤럭시워치 같이 개통','check',{online:1}), F('awatch','애플워치 같이 개통','check',{online:1}),
        F('net','인터넷 동판','check',{online:1}), F('used_amt','중고폰 반납 금액','money',{online:1}),
        F('_sd','대납','section'),
        F('daenap_official','유통망지원금','money'), F('daenap_etc','기타대납(잔여할부·위약금 등)','money'),
        F('_s2','부가서비스','section'),
        F('addons','가입한 부가서비스(여러 개 선택)','multi',{opts:ADDONS,pts:POINTS,wide:1}),
        F('_sp','전략 요금제(포인트 적립)','section'),
        F('splans','가입한 전략 요금제(여러 개 선택)','multi',{opts:PLANS,pts:POINTS,wide:1}),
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
      roles: R_MGR,
      desc: '전체 판매건을 한 화면에서 봅니다. 점장은 내 매장, 팀장은 내 지역, 이사·관리자는 전 매장.' },

    { id: 'battle', group: '영업', title: '배틀현황', icon: 'target', view: 'battle', launch: true, roles: R_ALL,
      desc: '삼성프리미엄 컨테스트 지점배틀(12/1~12/18) 팀별·매장별 스코어와 잔여 목표를 실시간으로 봅니다. 전 직원 공개.' },

    { id: 'todo', group: '영업', title: '오늘의 할 일', icon: 'calendar', view: 'todo', launch: true, roles: R_ALL,
      desc: '요금제 변경(93일·181일)과 기타 약속 날짜를 달력으로. 전 직원이 보고 누구든 처리할 수 있습니다.' },

    { id: 'happycall', group: '영업', title: '해피콜', icon: 'phone', view: 'records', kind: 'happycall', launch: true,
      roles: R_ALL, write: R_ALL, scope: 'own',
      desc: '판매사가 고객 동의 후 직접 녹음한 고지 파일·가입증서를 올리고, 약속 내용이 시스템과 맞는지 확인.',
      statuses: ['확인 대기','일치','불일치'],
      fields: [
        F('sale','연결 판매건','sale',{req:1}), F('ref_date','통화·고지일','date',{req:1}),
        F('rec','녹취 파일','file'), F('cert','가입증서','file',{accept:'image/*,application/pdf'}),
        F('promised','고객에게 고지한 내용','textarea',{wide:1}), F('daenap','대납 기록','money'),
        F('ai','AI 통화 분석','note',{text:'녹취를 올리면 AI가 약속·금액을 뽑아 판매일보와 대조 (다음 단계)'})
      ],
      cols: ['ref_date','_sale','daenap','_owner','_store','status'], approver: true },

    { id: 'ob', group: '영업', title: 'OB방', icon: 'target', view: 'ob', kind: 'ob', launch: true,
      roles: R_ALL, write: R_ALL, scope: 'own',
      desc: '고객에게 거는 영업 전화(오비콜) 상담을 녹취 파일 또는 익시오 통화 내역 캡처와 함께 등록합니다. 캡처는 번호·날짜·통화 시간을 자동으로 읽어 대조합니다. AI가 통화 조건에 맞는지 1차로 판정해 정상오비·비정상오비로 나눕니다. 전 직원 하루 5건(인정 기준) 이상이 목표이며, 실적을 만든 성공건은 따로 표시합니다.',
      statuses: ['분석 대기','정상오비','비정상오비'],
      fields: [
        F('ref_date','통화일','date',{req:1}),
        F('cust','고객명','text'), F('phone','고객 전화번호','phone',{req:1}),
        F('rec','상담 녹취 파일 (녹취·익시오 캡처 중 하나 필수)','file'),
        F('cap','익시오 통화 내역 캡처','file',{accept:'image/*'}),
        F('summary','상담 내용 요약(실제 안내·상담한 내용)','textarea',{wide:1,req:1,ph:'예: S26 번호이동 요금제·공시지원금 안내, 내일 방문 상담 약속'}),
        F('success','실적 창출 성공건(개통으로 이어짐)','check',{wide:1}),
        F('sale','연결 판매건(성공 시 선택)','sale'),
        F('memo','메모','textarea',{wide:1}),
      ],
      cols: ['ref_date','cust','phone','success','_owner','status'] },

    { id: 'daenap', group: '영업', title: '대납 관리', icon: 'won', view: 'records', kind: 'daenap',
      roles: R_ALL, write: R_ALL, scope: 'own',
      desc: '대납(지원금) 지급 요청·승인·지급 완료를 건별로 관리. 승인은 업무요청과 연결.',
      statuses: ['승인 대기','승인','지급 완료','반려'],
      fields: [
        F('sale','연결 판매건','sale',{req:1}), F('amount','대납 금액','money',{req:1}), F('way','지급 방법','select',{opts:O.payWay}),
        F('ref_date','지급 예정일','date'), F('account','받는 사람(이름만)','text'), F('memo','메모','textarea',{wide:1})
      ],
      cols: ['ref_date','_sale','amount','way','_owner','_store','status'], approver: true },

    { id: 'used', group: '영업', title: '중고폰 관리', icon: 'recycle', view: 'used', kind: 'used',
      roles: R_ALL, write: R_ALL, scope: 'store',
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
      roles: R_ALL, write: R_MGR, scope: 'store',
      desc: '매장별 단말 재고. 일련번호로 어느 매장에 있는지 바로 조회.',
      statuses: ['보유','판매','이동 중','반품'],
      fields: [
        F('model','모델','text',{req:1}), F('color','색상','text'), F('cap','용량','text'),
        F('serial','일련번호','text',{req:1}), F('ref_date','입고일','date'), F('memo','메모','textarea',{wide:1})
      ],
      cols: ['model','color','cap','serial','ref_date','_store','status'] },

    { id: 'stockcheck', group: '재고', title: '재고 실사', icon: 'clipboard', view: 'records', kind: 'stockcheck',
      roles: R_ALL, write: R_ALL, scope: 'store',
      desc: '매장 재고를 사진·일련번호로 실사하고 관리자가 서명으로 확인.',
      statuses: ['서명 대기','확인 완료','차이 있음'],
      fields: [
        F('ref_date','실사일','date',{req:1}), F('count','실사 수량','num',{req:1}),
        F('serials','일련번호 목록(한 줄에 하나)','textarea',{wide:1}), F('photo','진열·재고 사진','file',{accept:'image/*'}),
        F('sign','관리자 서명','sign',{wide:1})
      ],
      cols: ['ref_date','count','_owner','_store','status'], approver: true },

    // 인사
    { id: 'attend', group: '인사', title: '출퇴근', icon: 'clock', view: 'attend', launch: true, roles: R_ALL },

    { id: 'leave', group: '인사', title: '근무표', icon: 'calendar', view: 'schedule', kind: 'leave', launch: true,
      roles: R_ALL, write: R_MGR, scope: 'store',
      desc: '매장별 달력으로 그날 근무 인원과 휴무 인원을 봅니다. 휴무는 점장·팀장·관리자가 직원·날짜별로 직접 지정하고, 근무 인원은 매장 직원 중 그날 휴무가 아닌 사람으로 자동 계산됩니다.',
      leaveCats: ['정기 휴무','연차','오전 반차','오후 반차','병가','기타'] },

    // 소통 (맨 위 카테고리)
    { id: 'notice', group: '소통', title: '공지사항', icon: 'megaphone', view: 'board', kind: 'notice', launch: true,
      roles: R_ALL, write: R_MGR,
      desc: '관리자가 올린 공지·정책을 누가 읽었는지 확인.' },

    // 앱 불편 신고 — 전 직원이 올리고, 지정한 열람 권한자만 봄(제보함)
    { id: 'appfeedback', group: '소통', title: '앱 불편 신고', icon: 'bell', view: 'board', kind: 'appfeedback', launch: true,
      secret: true, roles: R_ALL, write: R_ALL, readRoles: R_ADMIN, writeLabel: '불편 신고하기',
      desc: '앱을 쓰다 불편한 점이나 고쳤으면 하는 점을 자유롭게 보냅니다. 내가 보낸 글은 나와 열람 권한자에게만 보입니다. 열람 권한은 관리자가 지정합니다.' },

    // 마음의 편지 — 전 직원이 올리고, 문구상 '대표님만 읽음'(실제 열람 권한은 관리자가 지정)
    { id: 'heartletter', group: '소통', title: '마음의 편지', icon: 'chat', view: 'board', kind: 'heartletter', launch: true,
      secret: true, roles: R_ALL, write: R_ALL, readRoles: R_ADMIN, writeLabel: '편지 쓰기', notice: '🔒 대표님만 읽습니다',
      desc: '평소 회사에 하고 싶었던 이야기를 자유롭게 남기는 곳입니다. 대표님만 읽으니 안심하고 쓰셔도 됩니다.' },

    { id: 'policyboard', group: '소통', title: '정책 게시판', icon: 'file', view: 'board', kind: 'policyboard',
      roles: R_ALL, write: R_ADMIN,
      desc: '정책서·단가 변경 안내를 올리는 곳. 읽음 확인 포함.' },

    // 결재(소통으로 합침) — 업무요청·승인함
    { id: 'request', group: '소통', title: '업무요청', icon: 'inbox', view: 'records', kind: 'request', launch: true,
      roles: R_ALL, write: R_ALL, scope: 'own',
      desc: '대납 승인·개통 취소처럼 승인이 필요한 일을 요청. 팀장·이사·관리자가 승인함에서 처리.',
      statuses: ['승인 대기','승인','반려'],
      fields: [
        F('cat','요청 종류','select',{opts:['대납 승인','개통 취소','단가 예외','재고 이동','기타'],req:1}),
        F('sale','연결 판매건','sale'), F('title','제목','text',{req:1,wide:1}), F('body','내용','textarea',{req:1,wide:1}),
        F('amount','관련 금액','money'), F('file','첨부','file')
      ],
      cols: ['created','cat','title','amount','_owner','_store','status'], approver: true },

    { id: 'approvals', group: '소통', title: '승인함', icon: 'check', view: 'approvals', launch: true, roles: R_APPR },

    { id: 'bot', group: '소통', title: '카톡 명령어', icon: 'chat', view: 'bot', roles: R_ADMIN },

    // 정산
    { id: 'pay', group: '정산', title: '수수료·급여', icon: 'wallet', view: 'pay', roles: R_ALL },

    // 관리 — adminLaunch:true → 런칭 때 직원·점장에겐 숨기고 대표·관리자에게만 보임(셋업용)
    { id: 'people', group: '관리', title: '직원·권한', icon: 'users', view: 'people', roles: R_ADMIN, adminLaunch: true },
    { id: 'models', group: '관리', title: '모델 관리', icon: 'box', view: 'models', roles: R_ADMIN, adminLaunch: true,
      desc: '판매 입력에서 고르는 모델 목록을 관리합니다. 필요 없는 모델 숨기기·직접 추가.' },
    { id: 'stores', group: '관리', title: '매장·IP 허용', icon: 'shop', view: 'stores', roles: R_ADMIN, adminLaunch: true },
    { id: 'logs', group: '관리', title: '활동 기록', icon: 'list', view: 'logs', roles: R_MGR, adminLaunch: true },
    { id: 'import', group: '관리', title: '전산 자료 올리기', icon: 'upload', view: 'import', roles: R_ADMIN, adminLaunch: true },
  ];

  // 바로가기(이미 쓰고 있는 도구) — 비어 있으면 메뉴에 '바로가기'가 안 보임
  const TOOLS = [];

  // 판매 1건 뒤에 남는 후속 업무 — 끝난 상태가 아니면 '남은 일'로 셈
  // (런칭 세트에서 대납·중고폰은 숨김 → 해피콜만 남김. 다시 켤 때 아래에 줄 추가)
  const FOLLOW = [
    { mod: 'happycall', done: ['일치','불일치'] },
  ];

  return { SERVER, ROLES, R_ALL, R_MGR, R_ADMIN, STORES, REGIONS, GROUP_ORDER, MODULES, TOOLS, FOLLOW, ADDONS, PLANS, PT_ADDONS, PT_PLANS, POINTS, CONTRACTS, TODO_DAYS };
})();
