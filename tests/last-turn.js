// 回歸測試：最後一回合（第 49 回合）、跨日考績、暴動工單的結算摘要
// 執行：node tests/last-turn.js（需要 playwright；可用 CHROME 指定瀏覽器路徑）
const { chromium } = require('playwright');
const path = require('path');
const plain = s => s.replace(/\u2060/g, '').replace(/\u00a0/g, ' ');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const fails = [], ok = (name, got, want) => { const y = got === want; console.log((y ? '通過 ' : '失敗 ') + name + '：' + got); if (!y) fails.push(name); };
  for (const camp of ['GOD', 'DEMON']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 845 } })).newPage();
    p.on('pageerror', e => fails.push(e.message));
    await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
    await p.evaluate(async camp => {
      skipOpening(); const m = loadMeta(); m.cultTutDone = m.tutDone = true; saveMeta(m);
      triggerStart(camp); startWork(); await new Promise(r => setTimeout(r, 400)); storyClose();
      // 選第一個選項，回傳當時的按鈕，之後拿來模擬讀屏點到舊選項
      window.pick = function () {
        Object.assign(state.stats, { mana: 90, faith: 55, chaos: 50 }); state.karmaDebt = 0;
        const old = [].slice.call(document.querySelectorAll('#choices-container button[onclick*=selectChoice]'));
        window.stale = function () { old.forEach(x => x.click()); document.querySelectorAll('#choices-container button').forEach(x => x.click()); selectChoice(0, true); ignoreTicket(true); };
        selectChoice(0, true);
      };
      window.look = () => ({ turn: state.turn, head: document.getElementById('last-result-head').innerText, day: document.getElementById('st-day').innerText, off: document.getElementById('screen-game').inert || document.getElementById('app-container').inert, focus: document.activeElement.id });
      state.turn = 6; pick();
    }, camp);
    await p.waitForTimeout(50);
    await p.evaluate(() => stale());
    let r = await p.evaluate(() => look());
    ok(camp + ' 考績開著點舊選項，回合不動', r.turn, 7);
    ok(camp + ' 考績開著背景停用', r.off, true);
    ok(camp + ' 焦點在考績上', r.focus, 'modal-review');
    await p.evaluate(() => { pickBoon(0); });
    await p.waitForTimeout(400);
    await p.evaluate(() => { storyClose(); state.turn = 48; renderTicket(normalizeTicket(offlineTicketFor({ kind: 'normal' }), { kind: 'normal' })); pick(); });
    await p.waitForTimeout(50);
    await p.evaluate(() => { for (let i = 0; i < 6; i++) stale(); });
    r = await p.evaluate(() => { updateHeaderUI(); return look(); });
    ok(camp + ' 最後一回合不超過 49', r.turn, 49);
    ok(camp + ' 結果標題', plain(r.head), '🎬 【第 7 天・第 7 回合的結果】');
    ok(camp + ' 面板', plain(r.day), '📅 第 7 天・第 7/7 回合（總 49/49）');
    ok(camp + ' 焦點在最終結算上', r.focus, 'modal-finale');
    for (const pre of ['', 'calm', 'calm+order', 'burn+calm']) for (const i of [0, 1, 2]) {
      const x = await p.evaluate(async ([camp, pre, i]) => {
        clearRun(); goHome(); triggerStart(camp); startWork(); await new Promise(r => setTimeout(r, 300)); storyClose();
        state.events = state.events.map(() => null); state.turn = 16; Object.assign(state.stats, { mana: 60, faith: 55, chaos: 50 });
        state.cults = []; const c = addCult('【測試教】'); c.unrest = 100; ledNewTurn(); TL().noHook = true;
        tpOpen(); renderTicket(normalizeTicket(makeCultTicket(c), { kind: 'cult', cult: c }));
        if (/burn/.test(pre)) burnFaith(); if (/calm/.test(pre)) cultCalm(c.id); if (/order/.test(pre)) restoreOrder();
        const t = state.currentTicket, n = netPreview(t.choices[i], t, effChoice(t.choices[i], t));
        const R = Math.random; let f = true; Math.random = () => f ? (f = false, 0) : R(); selectChoice(i, true); Math.random = R;
        const line = document.getElementById('last-result-text').textContent.split('\n').find(y => y.indexOf('📌') === 0);
        const g = k => { const m = line.match(new RegExp(k + ' ([+-]\\d+)')); return m ? Number(m[1]) : 0; };
        return [[g('[神魔]力'), g('信仰'), g('混沌'), g('因果債')].join(), [n.mana, n.faith, n.chaos, n.karma].join()];
      }, [camp, pre, i]);
      ok(camp + ' 暴動結算摘要＝預估（' + (pre || '直接處理') + '，選項 ' + (i + 1) + '）', x[0], x[1]);
    }
    await p.close();
  }
  await b.close();
  console.log(fails.length ? '未通過：' + fails.join('、') : '全部通過');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
