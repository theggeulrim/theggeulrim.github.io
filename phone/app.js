/* 기종별 가격 페이지: 조건 고르기 + 열 때마다 홈페이지 단가(OS_DATA)와 오늘 공시지원금으로 다시 계산
   (원본은 기종페이지_만들기/app.js) */
(function () {
    var D = window.PD, R = 0.059 / 12, st = D.st;
    var API = 'https://www.lguplus.com/uhdc/fo/prdv/mdlbsufu/v2/mdlb-sufu-list?onlnOrdrPsblEposDivsCd=Y&shwd=&sortOrd=00&urcWlcmAplyDivsCd=NONE&pageNo=1&rowSize=300';
    var FIX = { ip17: 1, ip17pr: 1 };
    function $(i) { return document.getElementById(i); }
    function w(n) { return Math.round(n).toLocaleString('ko-KR'); }
    function man(n) { return String(Math.round(n / 1000) / 10) + '만원'; }
    function f10(n) { return Math.floor(n / 10) * 10; }
    function inst(p, n) { if (!n || p <= 0) return [0, 0]; var ex = p * R / (1 - Math.pow(1 + R, -n)); return [f10(ex), Math.max(0, f10(ex * n - p))]; }
    function pick(id, key, num) {
        $(id).addEventListener('click', function (e) {
            var b = e.target.closest('button'); if (!b || b.disabled) return;
            st[key] = num ? +b.getAttribute('data-v') : b.getAttribute('data-v'); draw();
        });
    }
    function mark(id, v) { [].forEach.call($(id).children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') == String(v)); }); }
    function draw() {
        var c = D.caps[st.cap], q = c.q[st.type + st.plan], p = D.plans[st.plan], i = inst(q[2], st.n);
        mark('oCap', st.cap); mark('oType', st.type); mark('oPlan', st.plan); mark('oN', st.n);
        $('oHint').textContent = st.type === '2' ? '쓰던 번호 그대로 SKT·KT·알뜰폰에서 LG U+로 옮깁니다' : 'LG U+를 그대로 쓰면서 휴대폰만 바꿉니다';
        $('bFee').textContent = w(p.fee) + '원'; $('bPlan').textContent = p.name;
        $('bN').textContent = st.n ? ' (' + st.n + '개월)' : ' (일시불)'; $('bM').textContent = w(i[0]) + '원';
        $('bR').textContent = w(c.retail) + '원'; $('bS').textContent = w(q[0]) + '원'; $('bA').textContent = w(q[1]) + '원';
        $('bP').textContent = w(q[2]) + '원'; $('bI').textContent = w(i[1]) + '원'; $('bT').textContent = w(i[0] + p.fee);
        $('mbP').textContent = '할부원금 ' + w(q[2]) + '원';
        var href = '/?cap=' + encodeURIComponent(c.c) + '&type=' + st.type + '&plan=' + p.code + '#apply-' + D.id;
        [].forEach.call(document.querySelectorAll('.js-apply'), function (a) { a.setAttribute('href', href); });
    }
    pick('oCap', 'cap', 1); pick('oType', 'type'); pick('oPlan', 'plan'); pick('oN', 'n', 1); draw();
    [].forEach.call(document.querySelectorAll('[data-kakao]'), function (a) {
        a.addEventListener('click', function () { if (typeof fbq === 'function') fbq('trackCustom', 'KakaoClick'); });
    });

    /* 다시 계산: 홈페이지 단가와 오늘 공시지원금을 전부 받아온 경우에만 숫자를 바꾼다 (하나라도 실패하면 그대로 둠) */
    if (!window.fetch || !window.Promise) return;
    var TIER = { '85': D.plans['85'].code, '115': D.plans['115'].code };
    function sub(type, plan) {
        var key = 'osSub:' + type + '|' + plan;
        try { var s = JSON.parse(sessionStorage.getItem(key) || 'null'); if (s && Date.now() - s.t < 18e5) return Promise.resolve(s.v); } catch (e) {}
        return fetch(API + '&urcHphnEntrPsblKdCd=' + type + '&urcMblPpCd=' + plan, { credentials: 'omit' })
            .then(function (r) { if (!r.ok) throw 0; return r.json(); })
            .then(function (j) {
                var v = {}, l = j.dvicMdlbSufuDtoList || []; if (!l.length) throw 0;
                l.forEach(function (x) { v[x.urcTrmMdlCd] = +x.basicPlanPuanSuptAmt || 0; });
                try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v: v })); } catch (e) {}
                return v;
            });
    }
    var home = fetch('/', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (h) {
        var M = 'var OS_DATA=', i = h.indexOf(M), j = h.indexOf('\n', i); if (i < 0) throw 0;
        var o = JSON.parse(h.slice(i + M.length, j).trim().replace(/;$/, '')); if (!o.models || !o.ag) throw 0; return o;
    });
    Promise.all([home, sub('2', TIER['85']), sub('2', TIER['115']), sub('1', TIER['85']), sub('1', TIER['115'])]).then(function (a) {
        var O = a[0], live = { '285': a[1], '2115': a[2], '185': a[3], '1115': a[4] }, map = {};
        O.models.forEach(function (m) { map[m.id] = m; });
        function calc(m, c, t, tier) {
            var s;
            if (FIX[m.id]) s = t === '2' ? 550000 : 450000;
            else if (c.code && live[t + tier][c.code] != null) s = live[t + tier][c.code];
            else if (c.code && O.snap && O.snap[t] && O.snap[t][TIER[tier]] && O.snap[t][TIER[tier]][c.code] != null) s = O.snap[t][TIER[tier]][c.code];
            else s = (((O.fb[t] || {})[tier] || {})[m.id] || {})[c.c] || 0;
            var g = ((O.ag[t][tier] || {})[m.id] || {})[c.c] || 0;
            var prin = Math.max(0, c.retail - s - g), s2 = Math.min(s, c.retail), g2 = Math.min(g, Math.max(0, c.retail - s));
            return { retail: c.retail, sub: s2, ag: g2, prin: prin, tot: s2 + g2 };
        }
        var me = map[D.id]; if (!me || me.caps.length !== D.caps.length) return;
        for (var k = 0; k < me.caps.length; k++) if (me.caps[k].c !== D.caps[k].c) return;
        [].forEach.call(document.querySelectorAll('[data-v]'), function (el) {
            var p = el.getAttribute('data-v').split('.'); if (p.length !== 5) return;
            var m = map[p[0]], c = m && m.caps[+p[3]]; if (!c) return;
            var v = calc(m, c, p[1], p[2])[p[4]];
            el.textContent = el.getAttribute('data-f') === 'm' ? man(v) : w(v);
        });
        me.caps.forEach(function (c, i) {
            D.caps[i].retail = c.retail;
            ['285', '2115', '185', '1115'].forEach(function (key) {
                var r = calc(me, c, key.charAt(0), key.slice(1)); D.caps[i].q[key] = [r.sub, r.ag, r.prin];
            });
        });
        var d = new Date(), txt = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
        [].forEach.call(document.querySelectorAll('.js-date'), function (el) { el.textContent = txt; });
        draw();
    }).catch(function () {});
})();
