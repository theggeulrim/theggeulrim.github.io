// 모델 관리(관리자 전용) — LG 기본 목록(catalog.js)에서 필요 없는 모델을 숨기고, 없는 모델을 직접 추가
// 바꾼 내용은 ggr_settings(key 'models')에 저장돼 전 매장 판매 입력 검색에 바로 반영됨
(() => {
  const C = window.CFG;
  const { esc, $, $$, icon, badge, toast, drawer, closeDrawer, confirmBox } = UI;

  const KIND = { '5g-phone': '5G폰', '4g-phone': '4G폰', tablet: '태블릿', watch: '워치', notebook: '노트북', custom: '직접추가' };
  const MAKER = { samsung: '삼성', apple: '애플', etc: '기타', custom: '직접추가' };
  const kindLabel = k => KIND[k] || k || '기타';
  const makerLabel = m => MAKER[m] || m || '기타';

  VIEWS.models = async (el) => {
    if (!DB.isFull()) { el.innerHTML = '<p class="hint">이 화면은 대표·관리자만 볼 수 있습니다.</p>'; return; }
    const st = (VIEWS.models.state ||= { q: '', kind: '', show: '' });

    // 기본 목록(catalog.js) + 관리자가 직접 추가한 모델을 합쳐, 숨김 여부와 함께 보여줌
    const build = () => {
      const ov = DB.modelOverrides(), hidden = new Set(ov.hidden || []);
      const base = (window.LG_MODELS || []).map(m => ({ ...m, hidden: hidden.has(m.c), custom: false }));
      const added = (ov.added || []).map(a => ({ c: a.c, n: a.n, k: 'custom', m: 'custom', hidden: hidden.has(a.c), custom: true }));
      return [...added, ...base];
    };

    const render = () => {
      const all = build();
      const q = st.q.trim().toLowerCase();
      const list = all.filter(m =>
        (!st.kind || m.k === st.kind) &&
        (!st.show || (st.show === 'on' ? !m.hidden : m.hidden)) &&
        (!q || m.n.toLowerCase().includes(q) || m.c.toLowerCase().includes(q)));
      const onCnt = all.filter(m => !m.hidden).length;

      $('#md-sum', el).innerHTML = `보이는 모델 <b>${onCnt}</b>개 · 숨김 <b>${all.length - onCnt}</b>개 · 전체 ${all.length}개 · 아래 목록 ${list.length}개`;
      $('#md-body', el).innerHTML = list.length ? list.map(m => `
        <tr class="${m.hidden ? 'md-off' : ''}">
          <td data-l="모델명">${esc(m.n)}${m.custom ? ' <span class="badge">직접추가</span>' : ''}</td>
          <td data-l="모델코드"><code>${esc(m.c)}</code></td>
          <td data-l="종류">${esc(kindLabel(m.k))}</td>
          <td data-l="제조사">${esc(makerLabel(m.m))}</td>
          <td data-l="상태">${m.hidden ? '<span class="badge red">숨김</span>' : '<span class="badge green">보임</span>'}</td>
          <td data-l="" class="md-act">
            ${m.hidden
              ? `<button class="btn sm" data-show="${esc(m.c)}">되살리기</button>`
              : `<button class="btn sm" data-hide="${esc(m.c)}">숨기기</button>`}
            ${m.custom ? `<button class="btn sm danger" data-del="${esc(m.c)}">삭제</button>` : ''}
          </td>
        </tr>`).join('')
        : '<tr><td colspan="6" class="empty">조건에 맞는 모델이 없습니다</td></tr>';

      // 숨기기 = 판매 입력 검색에서 안 보이게(삭제 효과). 되살리기 = 다시 보이게
      $$('[data-hide]', el).forEach(b => b.onclick = async () => {
        const ov = DB.modelOverrides();
        await DB.saveModelOverrides({ hidden: [...(ov.hidden || []), b.dataset.hide], added: ov.added || [] });
        toast('숨겼습니다 · 판매 입력 검색에서 빠집니다', 'ok'); render();
      });
      $$('[data-show]', el).forEach(b => b.onclick = async () => {
        const ov = DB.modelOverrides();
        await DB.saveModelOverrides({ hidden: (ov.hidden || []).filter(c => c !== b.dataset.show), added: ov.added || [] });
        toast('다시 보이게 했습니다', 'ok'); render();
      });
      // 직접 추가한 모델만 완전 삭제
      $$('[data-del]', el).forEach(b => b.onclick = async () => {
        if (!(await confirmBox('직접 추가한 이 모델을 목록에서 지웁니다.', '삭제'))) return;
        const ov = DB.modelOverrides();
        await DB.saveModelOverrides({ hidden: (ov.hidden || []).filter(c => c !== b.dataset.del), added: (ov.added || []).filter(a => a.c !== b.dataset.del) });
        toast('삭제했습니다', 'ok'); render();
      });
      $$('#md-body tr', el).forEach(() => {});
    };

    // 모델 직접 추가 화면
    const openAdd = () => {
      const box = drawer('모델 직접 추가', `
        <form class="form" id="md-add">
          <p class="hint">목록에 없는 모델을 직접 넣습니다. 모델명과 모델코드를 적어 주세요. 추가하면 판매 입력 검색에 바로 나옵니다.</p>
          <div class="grid">
            <label class="fld wide"><span>모델명 <i class="req">*</i></span><input name="n" required placeholder="예: 갤럭시 Z Fold8 2TB"></label>
            <label class="fld wide"><span>모델코드 <i class="req">*</i></span><input name="c" required placeholder="예: SM-F971N2TB"></label>
          </div>
          <div class="row-btns sticky"><button type="button" class="btn" data-x>취소</button><button class="btn primary">추가</button></div>
        </form>`, { wide: true });
      $('[data-x]', box).onclick = closeDrawer;
      $('#md-add', box).onsubmit = async e => {
        e.preventDefault();
        const n = e.target.n.value.trim(), c = e.target.c.value.trim();
        if (!n || !c) return;
        const ov = DB.modelOverrides();
        if ((window.LG_MODELS || []).some(m => m.c === c) || (ov.added || []).some(a => a.c === c)) { toast('이미 있는 모델코드입니다', 'bad'); return; }
        await DB.saveModelOverrides({ hidden: (ov.hidden || []).filter(x => x !== c), added: [...(ov.added || []), { c, n }] });
        closeDrawer(); toast('추가했습니다', 'ok'); render();
      };
    };

    el.innerHTML = `
      <div class="view-head"><p class="hint">판매 입력에서 고르는 모델 목록입니다. 필요 없는 모델은 <b>숨기기</b>로 빼고, 목록에 없는 모델은 <b>직접 추가</b>로 넣으세요. (LG 기본 목록은 그대로 두고 위에 얹어서 저장됩니다)</p>
        <button class="btn primary" id="md-new">${icon('plus', 16)} 모델 직접 추가</button></div>
      <div class="filters">
        <label class="search">${icon('search', 16)}<input id="md-q" placeholder="모델명·모델코드 검색" value="${esc(st.q)}"></label>
        <select id="md-kind"><option value="">종류 전체</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${st.kind === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
        <select id="md-show"><option value="">보임·숨김 전체</option><option value="on" ${st.show === 'on' ? 'selected' : ''}>보이는 것만</option><option value="off" ${st.show === 'off' ? 'selected' : ''}>숨긴 것만</option></select>
      </div>
      <div class="sum" id="md-sum"></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>모델명</th><th>모델코드</th><th>종류</th><th>제조사</th><th>상태</th><th></th></tr></thead><tbody id="md-body"></tbody></table></div>`;

    $('#md-new', el).onclick = openAdd;
    $('#md-q', el).addEventListener('input', e => { st.q = e.target.value; render(); });
    $('#md-kind', el).addEventListener('change', e => { st.kind = e.target.value; render(); });
    $('#md-show', el).addEventListener('change', e => { st.show = e.target.value; render(); });
    render();
  };
})();
