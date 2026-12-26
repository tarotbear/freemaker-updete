// 타곰이 연구소 — 앱 본체
import { CARDS } from "./cards-data.js";
import { SPREADS, getSpread } from "./spreads.js";
import {
  PhysRandom, factoryDeck, isValidDeck, overhand, riffle, cutThree, restack, WashTable, mixMetric,
} from "./shuffle-engine.js";
import { TableView } from "./table-view.js";
import { SoundFX } from "./sound.js";
import { buildGuide, guideText } from "./navigator.js";
import { reply, QUICK_ASKS } from "./ai/chat.js";
import { bearSVG } from "./bear.js";

const APP_VERSION = "1.5.1";
const $ = (id) => document.getElementById(id);
const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const rng = new PhysRandom();
const fx = new SoundFX();

// ---------------------------------------------------------------- 저장소
const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  /** 저장에 성공하면 true. 실패하면 알리고(quiet 이면 조용히) false */
  set(key, val, quiet = false) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { if (!quiet) toast("저장 공간이 부족해 저장하지 못했습니다"); return false; }
  },
  remove(key) { try { localStorage.removeItem(key); } catch (e) { /* 무시 */ } },
};
const K = { deck: "tagomi_deck_v1", settings: "tagomi_settings_v1", history: "tagomi_history_v1", spread: "tagomi_spread_v1", draft: "tagomi_draft_v1" };

const settings = Object.assign({ sound: true, vibrate: true, reversed: true, zoom: 100 }, store.get(K.settings, {}));
function saveSettings() { store.set(K.settings, settings); }

// ---------------------------------------------------------------- 상태
const state = {
  deck: (() => { const d = store.get(K.deck, null); return isValidDeck(d, CARDS) ? d : factoryDeck(CARDS); })(),
  sessionStart: null, // 이번 셔플을 시작할 때의 덱 (섞임 측정용)
  log: [],
  busy: false, // 애니메이션 중
  washing: false,
  wash: null,
  cut: null, // { piles, order: [] }
  spreadKey: store.get(K.spread, "basic"),
  group: "tagomi",
  picks: [], // 펼친 덱에서의 위치(0=맨 위)
  focus: null,
  confirmed: false,
  drawn: [], // [{id, rev, flipped}]
  savedId: null,
  savedMemo: "", // 마지막으로 저장한 메모 (저장 안 한 내용이 있는지 볼 때 쓴다)
  view: "viewReading",
};
state.group = getSpread(state.spreadKey).group;
state.sessionStart = state.deck.slice();

function saveDeck() { store.set(K.deck, state.deck); }

// ---------------------------------------------------------------- 공통 UI
let toastTimer = null;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2200);
}

function applyZoom() {
  $("appScaleRoot").style.zoom = `${settings.zoom}%`;
  $("zoomLabel").textContent = `${settings.zoom}%`;
  $("optZoom").value = String(settings.zoom);
  requestAnimationFrame(() => { view.resize(); if (!$("secFan").classList.contains("hidden")) renderFan(); if (state.drawn.length) renderBoard(); });
}

function showView(id) {
  state.view = id;
  if (nav.open) closeNav();
  for (const v of ["viewReading", "viewDict", "viewHistory", "viewSettings"]) $(v).classList.toggle("hidden", v !== id);
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.view === id));
  if (id === "viewHistory") renderHistory();
  if (id === "viewDict") renderDict();
  if (id === "viewSettings" && typeof loadUpdateConfig === "function") loadUpdateConfig();
  if (id === "viewReading") requestAnimationFrame(() => view.resize());
  window.scrollTo({ top: 0 });
}

// ---------------------------------------------------------------- 스프레드 선택
function renderSpreadButtons() {
  document.querySelectorAll(".spread-group-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.group === state.group));
  const box = $("spreadButtons");
  box.innerHTML = SPREADS.filter((s) => s.group === state.group).map((s) =>
    `<button type="button" data-spread="${s.key}" class="chip ${s.key === state.spreadKey ? "is-active" : ""}">${esc(s.name)}</button>`).join("");
  const sp = getSpread(state.spreadKey);
  $("spreadDesc").textContent = sp.desc + (sp.needsReversal && !settings.reversed ? " — 지금은 역방향 사용이 꺼져 있어 답을 볼 수 없습니다. 설정에서 켜 주세요." : "");
}

function selectSpread(key) {
  if (state.confirmed) { toast("새 리딩을 시작한 뒤 바꿀 수 있습니다"); return; }
  state.spreadKey = key;
  store.set(K.spread, key);
  const n = getSpread(key).positions.length;
  if (state.picks.length > n) state.picks = state.picks.slice(0, n);
  renderSpreadButtons();
  if (!$("secFan").classList.contains("hidden")) { renderFan(); renderPicks(); }
  saveDraft();
}

// ---------------------------------------------------------------- 셔플 테이블
const view = new TableView($("tableCanvas"), $("imgCardBack"));
view.setStack(state.deck);

function updateMix(score) {
  const pct = Math.round(score * 100);
  $("mixBar").style.width = `${pct}%`;
  $("mixLabel").textContent = `${pct}%`;
}

function deckMix() { return mixMetric(state.sessionStart, state.deck).score; }

function setTableText(head, hint) {
  if (head != null) $("tableHeadline").textContent = head;
  if (hint != null) $("tableHint").textContent = hint;
}

function addLog(text) {
  state.log.push(text);
  $("shuffleLog").textContent = "셔플 기록: " + state.log.join(" → ");
}

function updateDeckInfo() {
  const rev = state.deck.filter((d) => d.rev).length;
  $("deckInfo").textContent = `78장 · 뒤집힌 카드 ${rev}장`;
}

function setButtons() {
  const lock = state.busy || !!state.cut;
  $("btnWash").textContent = state.washing ? "🤲 모으기" : "🖐 워시 시작";
  $("btnWash").disabled = state.busy || !!state.cut;
  for (const id of ["btnOverhand", "btnRiffle", "btnCut", "btnAuto"]) $(id).disabled = lock || state.washing;
  $("btnSpread").disabled = lock || state.washing;
  $("tableDot").className = `w-2 h-2 rounded-full ${state.washing || state.busy ? "bg-emerald-400 animate-pulse" : "bg-gold-400"}`;
}

/** 뒤집어 본 리딩이나 메모가 저장되지 않았으면 true */
function isUnsaved() {
  return state.drawn.some((d) => d.flipped) && (!state.savedId || $("memoInput").value.trim() !== state.savedMemo);
}
function okToDiscard() {
  return !isUnsaved() || confirm("저장하지 않은 리딩이나 메모가 있습니다. 지우고 계속할까요?");
}

/** 새 셔플을 시작해도 되면 true (저장하지 않은 리딩이 있으면 먼저 묻는다) */
function beginSessionIfNeeded() {
  // 펼친 뒤 다시 섞으면 새 셔플로 본다
  if (!$("secFan").classList.contains("hidden") || state.confirmed) {
    if (!okToDiscard()) return false;
    resetReadingArea();
  }
  return true;
}

let rustleAcc = 0;
function startWash() {
  if (!beginSessionIfNeeded()) return;
  state.washing = true;
  state.wash = new WashTable(state.deck, rng);
  view.startWash(state.wash);
  view.onWashFrame = (dt) => {
    rustleAcc += dt;
    if (rustleAcc > 0.12) { rustleAcc = 0; fx.rustle(0.8); }
    if ((view._mixT = (view._mixT || 0) + dt) > 0.25) { view._mixT = 0; updateMix(state.wash.mixLevel()); }
  };
  setTableText("테이블 워시 중 — 카드를 문질러 섞고 있습니다",
    "테이블을 문지르면 직접 섞을 수 있어요 (워시 중에는 테이블 위에서 화면이 스크롤되지 않습니다). 손을 떼면 두 손이 대신 섞습니다. 충분하다 싶을 때 [모으기]를 누르세요.");
  state.washStart = performance.now();
  setButtons();
}

function gatherWash() {
  state.washing = false;
  state.busy = true;
  view.onWashFrame = null;
  setButtons();
  setTableText("카드를 가운데로 쓸어 모으는 중…", "먼저 모인 카드가 아래에 깔리고, 반 바퀴 넘게 돈 카드는 위아래가 바뀝니다.");
  const secs = (performance.now() - state.washStart) / 1000;
  return new Promise((resolve) => {
    view.startGather(async () => {
      state.deck = state.wash.resultDeck();
      saveDeck();
      addLog(`워시 ${secs.toFixed(1)}초`);
      view.setStack(state.deck);
      await view.animateSquare(state.deck, () => fx.slap());
      state.busy = false;
      updateMix(deckMix());
      updateDeckInfo();
      setTableText("덱을 모았습니다", "오버핸드로 더 섞거나 3단 컷을 한 뒤 펼치세요.");
      setButtons();
      resolve();
    });
  });
}

async function doOverhand(times = 1) {
  if (!beginSessionIfNeeded()) return;
  state.busy = true; setButtons();
  setTableText("오버핸드 셔플 중…", "덱을 손에 쥐고 위에서 작은 뭉치를 엄지로 끌어 반대 손에 탁탁 떨어뜨립니다.");
  for (let t = 0; t < times; t++) {
    const before = state.deck;
    const r = overhand(before, rng);
    await view.animateOverhand(before, r.packets, () => fx.slap(0.8));
    state.deck = r.deck;
    addLog(`오버핸드(${r.packets.length}뭉치)`);
    view.setStack(state.deck);
  }
  await view.animateSquare(state.deck, () => fx.slap());
  saveDeck(); updateMix(deckMix());
  state.busy = false; setButtons();
  setTableText("오버핸드 셔플을 마쳤습니다", null);
}

async function doRiffle() {
  if (!beginSessionIfNeeded()) return;
  state.busy = true; setButtons();
  setTableText("리플 셔플 중…", "덱을 반으로 나눠 양쪽에서 한 장씩 맞물려 떨어뜨립니다.");
  const before = state.deck;
  const r = riffle(before, rng);
  await view.animateRiffle(before, r);
  state.deck = r.deck;
  view.setStack(state.deck);
  await view.animateSquare(state.deck, () => fx.slap());
  addLog(`리플(${r.cut}/${78 - r.cut})`);
  saveDeck(); updateMix(deckMix());
  state.busy = false; setButtons();
  setTableText("리플 셔플을 마쳤습니다", null);
}

async function doCut(autoOrder = null) {
  if (!beginSessionIfNeeded()) return;
  state.busy = true; setButtons();
  const piles = cutThree(state.deck, rng);
  setTableText("3단 컷 — 덱을 세 더미로 나눕니다", null);
  fx.snap();
  await view.animateCut(piles);
  state.busy = false;
  state.cut = { piles, order: [] };
  setButtons();
  setTableText("더미를 합칠 순서대로 터치하세요", "처음 터치한 더미가 맨 위로 갑니다. 세 더미를 모두 터치하면 하나로 합쳐집니다.");
  if (autoOrder) {
    for (const k of autoOrder) { await view.wait(260); await tapPile(k); }
  }
}

async function tapPile(k) {
  const c = state.cut;
  if (!c || state.busy || c.order.includes(k)) return;
  c.order.push(k);
  view.markPile(k, c.order.length);
  fx.tick();
  if (c.order.length < 3) return;
  state.busy = true; setButtons();
  const result = restack(c.piles, c.order);
  await view.animateRestack(c.piles, c.order, result);
  state.deck = result;
  view.setStack(state.deck);
  await view.animateSquare(state.deck, () => fx.slap());
  addLog(`3단 컷(${c.piles.map((p) => p.length).join("/")}, 순서 ${c.order.map((x) => "오중왼"[x]).join("")})`);
  state.cut = null;
  saveDeck(); updateMix(deckMix());
  state.busy = false; setButtons();
  setTableText("컷을 마쳤습니다", "준비되면 [펼치기]를 누르세요.");
}
view.onPileTap = (k) => tapPile(k);

async function autoShuffle() {
  if (!beginSessionIfNeeded()) return;
  startWash();
  setButtons();
  $("btnWash").disabled = true;
  setTableText("자동 셔플 — 워시 중", "워시 8초 → 모으기 → 오버핸드 6회 → 3단 컷 순서로 진행합니다. 테이블을 문질러 함께 섞어도 됩니다.");
  state.busy = true;
  await view.wait(8000);
  state.busy = false;
  await gatherWash();
  await doOverhand(6);
  const order = [0, 1, 2]; // 사람이 고르듯 합칠 순서는 물리 난수로 정한다
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  await doCut(order);
}

// ---------------------------------------------------------------- 반원 펼치기
function spreadOut() {
  if (state.busy || state.washing || state.cut) return;
  // 이미 펼쳐 놓았으면 고른 카드를 지우지 않고 그 자리로 옮겨 간다
  if (!$("secFan").classList.contains("hidden")) { $(state.confirmed ? "secBoard" : "secFan").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (!state.log.length && !confirm("이번에는 섞지 않았습니다. 지난 덱 상태 그대로 펼칠까요?")) return;
  state.picks = []; state.focus = null;
  $("secFan").classList.remove("hidden");
  fx.chime(528);
  renderFan(); renderPicks();
  saveDraft();
  setTimeout(() => $("secFan").scrollIntoView({ behavior: "smooth", block: "start" }), 80);
}

function fanGeom() {
  const stage = $("fanStage");
  const W = stage.clientWidth || 340, H = stage.clientHeight || 190;
  const cw = W < 420 ? 26 : W < 640 ? 32 : 40;
  const ch = Math.round(cw * 1.55);
  return { W, H, cw, ch, cx: W / 2, cy: H - 16, rx: Math.max(80, Math.min(W * 0.5 - ch * 1.05, 330)), ry: Math.max(50, Math.min(H - ch - 34, 150)) };
}

function renderFan() {
  const box = $("fanCards");
  const g = fanGeom();
  const back = $("imgCardBack").src;
  const n = state.deck.length;
  let html = "";
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * 74 * Math.PI / 180;
    const x = g.cx + Math.sin(a) * g.rx - g.cw / 2;
    const y = g.cy - Math.cos(a) * g.ry - g.ch;
    const picked = state.picks.indexOf(i);
    const lift = picked >= 0 ? -20 : state.focus === i ? -10 : 0;
    html += `<div class="fan-card ${picked >= 0 ? "is-picked" : ""} ${state.focus === i ? "is-focus" : ""}" data-i="${i}"
      style="width:${g.cw}px;height:${g.ch}px;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;z-index:${i + 1};background-image:url('${back}');transform:rotate(${(a * 180 / Math.PI).toFixed(2)}deg) translateY(${lift}px)">
      ${picked >= 0 ? `<span class="fan-badge">${picked + 1}</span>` : ""}</div>`;
  }
  box.innerHTML = html;
}

function fanToast(msg, hi = false) {
  const t = $("fanToast");
  t.textContent = msg;
  t.classList.toggle("is-hi", hi);
}

function togglePick(i) {
  if (state.confirmed || i == null) return;
  const need = getSpread(state.spreadKey).positions.length;
  const at = state.picks.indexOf(i);
  if (at >= 0) {
    state.picks.splice(at, 1);
    fx.tick();
    fanToast("선택을 취소했습니다");
  } else {
    if (state.picks.length >= need) { fanToast("모두 골랐습니다. 바꾸려면 고른 카드를 다시 터치하세요", true); return; }
    state.picks.push(i);
    fx.chime(620); fx.buzz(6);
    const left = need - state.picks.length;
    fanToast(left ? `${state.picks.length}번째 카드 · 남은 ${left}장` : "✦ 모두 골랐습니다. [선택 확정]을 누르세요 ✦", !left);
  }
  renderFan(); renderPicks();
  saveDraft();
}

function setFocus(i) {
  state.focus = i;
  $("fanSlider").value = String(i + 1);
  document.querySelectorAll("#fanCards .fan-card").forEach((el) => {
    const k = Number(el.dataset.i);
    const picked = state.picks.includes(k);
    el.classList.toggle("is-focus", k === i);
    const lift = picked ? -20 : k === i ? -10 : 0;
    el.style.transform = el.style.transform.replace(/translateY\([^)]*\)/, `translateY(${lift}px)`);
  });
  renderPickButton();
}

function renderPickButton() {
  const b = $("btnPickFocused");
  const i = state.focus;
  if (state.confirmed) { b.textContent = "확정됨"; b.disabled = true; return; }
  b.disabled = false;
  b.textContent = i == null ? "✦ 슬라이더 위치 선택" : state.picks.includes(i) ? `↩ ${i + 1}번째 카드 취소` : `✦ ${i + 1}번째 카드 선택`;
}

function renderPicks() {
  const sp = getSpread(state.spreadKey);
  const need = sp.positions.length;
  $("pickChips").innerHTML = state.picks.length
    ? state.picks.map((i, k) => `<button type="button" ${state.confirmed ? "disabled" : `data-unpick="${i}"`} class="chip">${k + 1}. ${esc(sp.positions[k].name)}${state.confirmed ? "" : " ✕"}</button>`).join("")
    : `<span class="text-[11px] text-slate-400">${esc(sp.name)}: 카드를 고를 차례입니다.</span>`;
  const c = $("btnConfirm");
  c.disabled = state.confirmed || state.picks.length !== need;
  c.textContent = state.confirmed ? "✓ 확정됨" : state.picks.length === need ? "✓ 선택 확정" : `✓ 선택 확정 (${need - state.picks.length}장 더)`;
  renderPickButton();
}

function confirmPicks() {
  const sp = getSpread(state.spreadKey);
  if (state.confirmed || state.picks.length !== sp.positions.length) return;
  state.confirmed = true;
  state.drawn = state.picks.map((i) => ({ id: state.deck[i].id, rev: state.deck[i].rev, flipped: false }));
  // 뽑은 카드는 리딩 뒤 덱 맨 위로 돌아간다 (뽑은 순서대로)
  const chosen = new Set(state.picks);
  state.deck = [...state.picks.map((i) => state.deck[i]), ...state.deck.filter((_, i) => !chosen.has(i))];
  saveDeck();
  state.savedId = null; state.savedMemo = "";
  $("memoInput").value = "";
  fx.chime(784);
  renderPicks();
  fanToast("✦ 확정되었습니다. 아래에서 카드를 뒤집어 보세요 ✦", true);
  $("secBoard").classList.remove("hidden");
  renderBoard();
  saveDraft();
  setTimeout(() => $("secBoard").scrollIntoView({ behavior: "smooth", block: "start" }), 150);
}

// ---------------------------------------------------------------- 리딩 보드
function isRev(item) { return settings.reversed && item.rev; }

function cardFace(card, rev) {
  return `<img src="${card.img}" alt="${esc(card.ko)}" class="w-full h-full object-cover ${rev ? "rotate-180" : ""}" draggable="false" />`;
}

function boardHTML(sp, items, interactive, revOn = settings.reversed, avail = 0) {
  // 배치도 크기 계산
  const P = sp.positions;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of P) {
    const hw = p.rot ? 0.75 : 0.5, hh = p.rot ? 0.5 : 0.75;
    minX = Math.min(minX, p.x - hw); maxX = Math.max(maxX, p.x + hw);
    minY = Math.min(minY, p.y - hh); maxY = Math.max(maxY, p.y + hh);
  }
  // 패딩을 뺀 실제 안쪽 폭 기준
  const W = Math.min((avail || $("boardLayout").clientWidth || 320) - 4, 720);
  const unit = Math.min(W / (maxX - minX + 0.3), 120, 520 / (maxY - minY + 0.3));
  const width = (maxX - minX + 0.3) * unit, height = (maxY - minY + 0.3) * unit + 18;
  const cw = unit * 0.92, ch = cw * 1.5;
  const back = $("imgCardBack").src;
  let html = `<div class="relative mx-auto" style="width:${width.toFixed(0)}px;height:${height.toFixed(0)}px">`;
  P.forEach((p, k) => {
    const it = items[k];
    if (!it) return;
    const cx = (p.x - minX + 0.15) * unit, cy = (p.y - minY + 0.15) * unit;
    const card = CARD[it.id];
    html += `<div class="board-slot" style="left:${(cx - cw / 2).toFixed(1)}px;top:${(cy - ch / 2).toFixed(1)}px;width:${cw.toFixed(1)}px;height:${ch.toFixed(1)}px;transform:rotate(${p.rot || 0}deg);z-index:${p.rot ? 20 : 10}">
      <div class="flip-box ${interactive ? "cursor-pointer" : ""}" data-flip="${k}">
        <div class="flip-inner ${it.flipped ? "is-flipped" : ""}">
          <div class="flip-face" style="background-image:url('${back}')"></div>
          <div class="flip-face flip-front">${cardFace(card, revOn && it.rev)}</div>
        </div>
      </div>
      <span class="slot-num" style="transform:rotate(${-(p.rot || 0)}deg)">${k + 1}</span>
    </div>`;
  });
  return html + "</div>";
}

function renderBoard() {
  const sp = getSpread(state.spreadKey);
  $("boardTitle").textContent = `${sp.name} 리딩 보드`;
  const q = $("questionInput").value.trim();
  $("boardQuestion").textContent = q ? `질문: ${q}` : "";
  $("boardLayout").innerHTML = boardHTML(sp, state.drawn, true);
  $("btnFlipAll").classList.toggle("hidden", state.drawn.every((d) => d.flipped));
  renderReading();
}

function flip(k) {
  const it = state.drawn[k];
  if (!it) return;
  if (it.flipped) { openCard(it.id, isRev(it)); return; }
  it.flipped = true;
  fx.chime(784); fx.buzz(10);
  const el = document.querySelector(`#boardLayout [data-flip="${k}"] .flip-inner`);
  if (el) el.classList.add("is-flipped");
  $("btnFlipAll").classList.toggle("hidden", state.drawn.every((d) => d.flipped));
  renderReading();
  saveDraft();
}

function keywordChips(list, cls) {
  return list.map((w) => `<span class="kw ${cls}">${esc(w)}</span>`).join("");
}

function meaningHTML(card, rev) {
  if (!rev) return `<div class="flex flex-wrap gap-1">${keywordChips(card.up, "kw-up")}</div>`;
  let h = `<div class="flex flex-wrap gap-1">${keywordChips(card.rev, "kw-rev")}</div>`;
  if (card.revNeg) h += `<div class="text-[11px] text-rose-300 mt-1.5">부정적으로 해석할 때</div><div class="flex flex-wrap gap-1 mt-1">${keywordChips(card.revNeg, "kw-neg")}</div>`;
  return h;
}

function readingItemsHTML(sp, items) {
  return items.map((it, k) => {
    if (!it.flipped) return "";
    const card = CARD[it.id];
    const rev = isRev(it);
    const pos = sp.positions[k];
    return `<div class="bg-midnight-950/90 border border-gold-500/30 rounded-xl p-3 space-y-2">
      <div class="flex items-start gap-2.5">
        <img src="${card.img}" alt="" class="w-12 rounded border border-gold-500/40 ${rev ? "rotate-180" : ""}" />
        <div class="min-w-0">
          <div class="text-xs font-serif font-bold text-gold-300">${k + 1}. ${esc(pos.name)}</div>
          ${pos.hint ? `<div class="text-[11px] text-slate-400">${esc(pos.hint)}</div>` : ""}
          <div class="text-sm font-serif font-bold text-white mt-0.5">${esc(card.ko)} <span class="${rev ? "text-amber-300" : "text-emerald-300"} text-xs">${rev ? "역방향 ↓" : "정방향 ↑"}</span></div>
        </div>
      </div>
      ${meaningHTML(card, rev)}
      ${card.note ? `<div class="text-[11px] text-slate-500">메모: ${esc(card.note)}</div>` : ""}
    </div>`;
  }).join("");
}

function summaryHTML(sp, items) {
  const open = items.filter((d) => d.flipped);
  if (!open.length) return "";
  const n = open.length;
  const cards = open.map((d) => CARD[d.id]);
  const major = cards.filter((c) => c.arcana === "major").length;
  const rev = open.filter(isRev).length;
  const suits = { w: 0, c: 0, s: 0, p: 0 };
  cards.forEach((c) => { if (c.suit in suits) suits[c.suit]++; });
  const court = cards.filter((c) => c.arcana === "minor" && c.num >= 11).length;
  const nums = {};
  cards.forEach((c) => { if (c.arcana === "minor" && c.num <= 10) nums[c.num] = (nums[c.num] || 0) + 1; });
  const repeat = Object.entries(nums).filter(([, v]) => v >= 2).map(([k, v]) => `${k === "1" ? "에이스" : k} ${v}장`);
  const suitName = { w: "완즈(불·열정과 행동)", c: "컵(물·감정과 관계)", s: "소드(공기·생각과 갈등)", p: "펜타클(흙·현실과 돈)" };
  const top = Object.entries(suits).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0);
  const lines = [];
  lines.push(`펼친 카드 ${n}장 중 메이저 ${major}장, 마이너 ${n - major}장${settings.reversed ? `, 정방향 ${n - rev}장 · 역방향 ${rev}장` : ""}입니다.`);
  if (n >= 3 && major / n >= 0.5) lines.push("메이저 카드 비중이 높아 큰 흐름이나 중요한 전환점의 비중이 큰 배열입니다.");
  if (top.length && n >= 3 && top[0][1] >= Math.ceil(n * 0.4) && top[0][1] >= 2) lines.push(`${suitName[top[0][0]]} 카드가 ${top[0][1]}장으로 가장 많습니다.`);
  if (top.length) lines.push(`수트 분포: ${top.map(([k, v]) => `${suitName[k].split("(")[0]} ${v}`).join(" · ")}`);
  if (court) lines.push(`인물 카드(페이지·나이트·퀸·킹) ${court}장이 나왔습니다.`);
  if (repeat.length) lines.push(`같은 숫자 반복: ${repeat.join(", ")}`);
  if (sp.key === "yesno" && items[0]?.flipped && settings.reversed) lines.push(`예/아니오 답: <strong>${isRev(items[0]) ? "아니오 (역방향)" : "예 (정방향)"}</strong>`);
  return `<div class="font-serif font-bold text-gold-300 mb-1.5">🐻‍❄️ 배열 한눈에 보기</div>` + lines.map((l) => `<p>${l}</p>`).join("");
}

function renderReading() {
  const sp = getSpread(state.spreadKey);
  const any = state.drawn.some((d) => d.flipped);
  $("readingPanel").classList.toggle("hidden", !any);
  if (!any) return;
  $("readingList").innerHTML = readingItemsHTML(sp, state.drawn);
  $("readingSummary").innerHTML = summaryHTML(sp, state.drawn);
  const left = state.drawn.filter((d) => !d.flipped).length;
  $("navInviteText").innerHTML = left
    ? `카드를 다 뒤집으면 전체 흐름까지 같이 읽을 수 있어요. <span class="nav-dim">(남은 카드 ${left}장)</span>`
    : `카드 뜻만 보고 이어 읽기 어렵다면 타곰이가 자리와 흐름을 짚어 줄게요.`;
  if (nav.open && !nav.src.rec) refreshNav();
}

function readingText(rec) {
  const sp = getSpread(rec.spread);
  const lines = [`🔮 타곰이 연구소 — ${sp.name}`, rec.question ? `질문: ${rec.question}` : "", ""];
  rec.cards.forEach((it, k) => {
    const c = CARD[it.id];
    const rev = rec.reversedOn && it.rev;
    lines.push(`${k + 1}. ${sp.positions[k].name}: ${c.ko} ${rev ? "(역방향)" : "(정방향)"}`);
    lines.push(`   ${(rev ? c.rev : c.up).join(", ")}`);
  });
  if (rec.memo) lines.push("", "메모:", rec.memo);
  return lines.filter((l, i) => l !== "" || i > 1).join("\n");
}

function currentRecord() {
  return {
    id: state.savedId || `r${Date.now()}`,
    date: new Date().toISOString(),
    spread: state.spreadKey,
    question: $("questionInput").value.trim(),
    cards: state.drawn.map((d) => ({ id: d.id, rev: d.rev })),
    reversedOn: settings.reversed,
    memo: $("memoInput").value.trim(),
    log: state.log.slice(),
  };
}

function saveReading() {
  if (!state.drawn.length) return;
  const rec = currentRecord();
  const list = store.get(K.history, []);
  const at = list.findIndex((r) => r.id === rec.id);
  if (at >= 0) { rec.date = list[at].date; list[at] = rec; } // 다시 저장해도 처음 리딩한 날짜와 순서를 지킨다
  else list.unshift(rec);
  if (!store.set(K.history, list.slice(0, 300))) return;
  state.savedId = rec.id; state.savedMemo = rec.memo;
  saveDraft();
  toast("기록에 저장했습니다");
}

async function shareText(text) {
  try {
    if (window.TagomiAndroid && window.TagomiAndroid.share) { window.TagomiAndroid.share(text); return; }
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    toast("복사했습니다");
  } catch (e) { /* 취소 */ }
}

function resetReadingArea() {
  if (nav.open) closeNav();
  state.picks = []; state.focus = null; state.confirmed = false; state.drawn = []; state.savedId = null; state.savedMemo = "";
  store.remove(K.draft);
  state.log = []; state.sessionStart = state.deck.slice();
  $("shuffleLog").textContent = "";
  updateMix(0);
  $("secFan").classList.add("hidden");
  $("secBoard").classList.add("hidden");
  $("readingPanel").classList.add("hidden");
}

// ---------------------------------------------------------------- 진행 중인 리딩 이어 하기
// 앱이 꺼지거나 화면이 다시 만들어져도 펼친 덱·고른 카드·뒤집은 카드·메모를 되살린다.
function saveDraft() {
  if ($("secFan").classList.contains("hidden")) return;
  store.set(K.draft, {
    spread: state.spreadKey, picks: state.picks, confirmed: state.confirmed, drawn: state.drawn,
    savedId: state.savedId, savedMemo: state.savedMemo, log: state.log, mix: $("mixLabel").textContent,
    question: $("questionInput").value, memo: $("memoInput").value,
  }, true);
}

function isValidDraft(d) {
  if (!d || !SPREADS.some((s) => s.key === d.spread) || !Array.isArray(d.picks) || !Array.isArray(d.drawn) || !Array.isArray(d.log)) return false;
  const need = getSpread(d.spread).positions.length;
  if (new Set(d.picks).size !== d.picks.length || !d.picks.every((i) => Number.isInteger(i) && i >= 0 && i < state.deck.length)) return false;
  if (!d.confirmed) return d.picks.length <= need && !d.drawn.length;
  return d.picks.length === need && d.drawn.length === need && d.drawn.every((c) => c && CARD[c.id]);
}

function restoreDraft() {
  const d = store.get(K.draft, null);
  if (!d) return;
  if (!isValidDraft(d)) { store.remove(K.draft); return; }
  Object.assign(state, {
    spreadKey: d.spread, group: getSpread(d.spread).group, picks: d.picks, confirmed: !!d.confirmed,
    drawn: d.drawn.map((c) => ({ id: c.id, rev: !!c.rev, flipped: !!c.flipped })),
    savedId: d.savedId || null, savedMemo: d.savedMemo || "", log: d.log,
  });
  $("questionInput").value = d.question || "";
  $("memoInput").value = d.memo || "";
  updateMix((parseInt(d.mix, 10) || 0) / 100);
  if (state.log.length) $("shuffleLog").textContent = "셔플 기록: " + state.log.join(" → ");
  renderSpreadButtons();
  $("secFan").classList.remove("hidden");
  renderFan(); renderPicks();
  if (state.confirmed) { $("secBoard").classList.remove("hidden"); renderBoard(); }
  setTableText("지난번에 하던 리딩을 이어서 보여 줍니다", "새로 시작하려면 다시 섞거나 [새 리딩]을 누르세요.");
}

function newReading() {
  if (!okToDiscard()) return;
  resetReadingArea();
  view.setStack(state.deck);
  setTableText("덱이 테이블 가운데에 놓여 있습니다", "지난 리딩에 쓴 카드는 덱 맨 위로 돌아갔습니다. 다시 섞어 주세요.");
  setButtons();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------------------------------------------------------------- 카드 상세 · 사전
function openCard(id, revFirst = false) {
  const c = CARD[id];
  $("modalTitle").textContent = c.ko;
  $("modalSub").textContent = `${c.en}${c.arcana === "major" ? ` · ${c.roman}` : ` · ${c.element}`} · 교재 ${c.page}쪽`;
  $("modalImg").src = c.img;
  $("modalImg").classList.toggle("rotate-180", !!revFirst);
  const sec = (title, cls, list) => `<div><div class="text-xs font-bold ${cls} mb-1">${title}</div><div class="flex flex-wrap gap-1">${keywordChips(list, cls === "text-emerald-300" ? "kw-up" : cls === "text-amber-300" ? "kw-rev" : "kw-neg")}</div></div>`;
  let body = sec("정방향", "text-emerald-300", c.up) + sec("역방향", "text-amber-300", c.rev);
  if (c.revNeg) body += sec("역방향 (부정적 해석 시)", "text-rose-300", c.revNeg);
  if (c.note) body += `<p class="text-[11px] text-slate-400">검수 메모: ${esc(c.note)}</p>`;
  $("modalBody").innerHTML = body;
  $("cardModal").classList.remove("hidden"); $("cardModal").classList.add("flex");
}
function closeModal() { $("cardModal").classList.add("hidden"); $("cardModal").classList.remove("flex"); }

let dictFilter = "all";
function renderDict() {
  const tabs = [["all", "전체"], ["major", "메이저"], ["w", "완즈"], ["c", "컵"], ["s", "소드"], ["p", "펜타클"]];
  $("dictTabs").innerHTML = tabs.map(([k, n]) => `<button type="button" data-dict="${k}" class="chip ${k === dictFilter ? "is-active" : ""}">${n}</button>`).join("");
  const q = $("dictSearch").value.trim();
  const list = CARDS.filter((c) => (dictFilter === "all" || c.suit === dictFilter) &&
    (!q || c.ko.includes(q) || c.en.toLowerCase().includes(q.toLowerCase()) || [...c.up, ...c.rev, ...(c.revNeg || [])].some((w) => w.includes(q))));
  $("dictGrid").innerHTML = list.map((c) => `<button type="button" data-card="${c.id}" class="text-center space-y-1">
    <img src="${c.img}" alt="" loading="lazy" class="w-full rounded-md border border-gold-500/40" />
    <div class="text-[10px] text-amber-100 leading-tight">${esc(c.ko)}</div></button>`).join("") || `<p class="col-span-4 text-xs text-slate-400">찾는 카드가 없습니다.</p>`;
}

// ---------------------------------------------------------------- 기록
function renderHistory() {
  const list = store.get(K.history, []);
  if (!list.length) { $("historyList").innerHTML = `<p class="text-xs text-slate-400">저장한 리딩이 없습니다. 리딩 노트에서 [저장]을 누르면 여기에 남습니다.</p>`; return; }
  $("historyList").innerHTML = list.map((r) => {
    const sp = getSpread(r.spread);
    const d = new Date(r.date);
    const when = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return `<details class="bg-midnight-950/85 border border-gold-500/25 rounded-xl p-3">
      <summary class="cursor-pointer list-none">
        <div class="flex items-center justify-between gap-2"><span class="text-sm font-serif font-bold text-gold-300">${esc(sp.name)}</span><span class="text-[11px] text-slate-400">${when}</span></div>
        <div class="text-xs text-amber-100/90 mt-0.5 truncate">${esc(r.question || "질문 없음")}</div>
        <div class="text-[11px] text-slate-400 mt-0.5 truncate">${r.cards.map((c) => esc(CARD[c.id].ko) + (r.reversedOn && c.rev ? "(역)" : "")).join(" · ")}</div>
      </summary>
      <div class="mt-3 space-y-3">
        <div class="overflow-x-auto">${boardHTML(sp, r.cards.map((c) => ({ ...c, flipped: true })), false, r.reversedOn, ($("historyList").clientWidth || 320) - 26)}</div>
        <div class="grid grid-cols-1 gap-2">${histItems(sp, r)}</div>
        ${r.memo ? `<div class="text-xs text-amber-50 whitespace-pre-wrap bg-midnight-900/80 rounded-lg p-2.5 border border-slate-800">${esc(r.memo)}</div>` : ""}
        ${r.log && r.log.length ? `<div class="text-[11px] text-slate-500">셔플: ${esc(r.log.join(" → "))}</div>` : ""}
        <div class="flex gap-1.5"><button type="button" data-guide="${r.id}" class="btn-main flex-1">🔮 타곰이 해석</button><button type="button" data-share="${r.id}" class="btn-op flex-1">📤 공유</button><button type="button" data-del="${r.id}" class="btn-op flex-1 !text-rose-300">🗑 삭제</button></div>
      </div>
    </details>`;
  }).join("");
}

function histItems(sp, r) {
  const save = settings.reversed;
  settings.reversed = r.reversedOn; // 저장 당시 설정으로 보여 준다
  const html = readingItemsHTML(sp, r.cards.map((c) => ({ ...c, flipped: true })));
  settings.reversed = save;
  return html;
}

// ---------------------------------------------------------------- 이벤트
function bind() {
  document.querySelectorAll(".spread-group-btn").forEach((b) => b.addEventListener("click", () => { state.group = b.dataset.group; renderSpreadButtons(); }));
  $("spreadButtons").addEventListener("click", (e) => { const b = e.target.closest("[data-spread]"); if (b) selectSpread(b.dataset.spread); });

  $("btnWash").addEventListener("click", () => { if (state.washing) gatherWash(); else startWash(); });
  $("btnOverhand").addEventListener("click", () => doOverhand(1));
  $("btnRiffle").addEventListener("click", () => doRiffle());
  $("btnCut").addEventListener("click", () => doCut());
  $("btnAuto").addEventListener("click", () => autoShuffle());
  $("btnSpread").addEventListener("click", spreadOut);
  $("btnBackToTable").addEventListener("click", () => { newReading(); });

  const fan = $("fanCards");
  fan.addEventListener("click", (e) => { const c = e.target.closest(".fan-card"); if (!c) return; const i = Number(c.dataset.i); setFocus(i); togglePick(i); });
  fan.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") { const c = e.target.closest(".fan-card"); if (c) setFocus(Number(c.dataset.i)); return; }
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const c = el && el.closest && el.closest(".fan-card");
    if (c && Number(c.dataset.i) !== state.focus) setFocus(Number(c.dataset.i));
  });
  $("fanSlider").addEventListener("input", (e) => setFocus(Number(e.target.value) - 1));
  $("btnPickFocused").addEventListener("click", () => { if (state.focus == null) setFocus(Number($("fanSlider").value) - 1); togglePick(state.focus); });
  $("btnConfirm").addEventListener("click", confirmPicks);
  $("pickChips").addEventListener("click", (e) => { const b = e.target.closest("[data-unpick]"); if (b) togglePick(Number(b.dataset.unpick)); });

  $("boardLayout").addEventListener("click", (e) => { const b = e.target.closest("[data-flip]"); if (b) flip(Number(b.dataset.flip)); });
  $("btnFlipAll").addEventListener("click", () => {
    state.drawn.forEach((d, k) => { if (!d.flipped) setTimeout(() => { if (state.drawn[k] === d && !d.flipped) flip(k); }, k * 160); });
  });
  $("btnSaveReading").addEventListener("click", saveReading);
  $("btnShareReading").addEventListener("click", () => shareText(readingText(currentRecord())));
  $("btnNewReading").addEventListener("click", newReading);

  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));
  $("dictTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-dict]"); if (b) { dictFilter = b.dataset.dict; renderDict(); } });
  $("dictSearch").addEventListener("input", renderDict);
  $("dictGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-card]"); if (b) openCard(b.dataset.card); });
  $("historyList").addEventListener("click", (e) => {
    const g = e.target.closest("[data-guide]");
    if (g) {
      const rec = store.get(K.history, []).find((x) => x.id === g.dataset.guide);
      if (rec) openNav({ sp: getSpread(rec.spread), items: rec.cards.map((c) => ({ ...c, flipped: true })), reversedOn: rec.reversedOn, question: rec.question, rec, root: g.closest("details") });
      return;
    }
    const del = e.target.closest("[data-del]");
    if (del) {
      if (!confirm("이 기록을 삭제할까요?")) return;
      if (!store.set(K.history, store.get(K.history, []).filter((r) => r.id !== del.dataset.del))) return;
      if (state.savedId === del.dataset.del) { state.savedId = null; state.savedMemo = ""; saveDraft(); }
      renderHistory();
      return;
    }
    const sh = e.target.closest("[data-share]");
    if (sh) { const r = store.get(K.history, []).find((x) => x.id === sh.dataset.share); if (r) shareText(readingText(r)); }
  });
  $("btnModalClose").addEventListener("click", closeModal);
  $("cardModal").addEventListener("click", (e) => { if (e.target === $("cardModal")) closeModal(); });

  const syncSound = () => { fx.enabled = settings.sound; fx.vibrate = settings.vibrate; $("btnSound").textContent = settings.sound ? "🔊" : "🔇"; $("optSound").checked = settings.sound; $("optVibrate").checked = settings.vibrate; $("optReversed").checked = settings.reversed; };
  $("btnSound").addEventListener("click", () => { settings.sound = !settings.sound; saveSettings(); syncSound(); });
  $("optSound").addEventListener("change", (e) => { settings.sound = e.target.checked; saveSettings(); syncSound(); });
  $("optVibrate").addEventListener("change", (e) => { settings.vibrate = e.target.checked; saveSettings(); syncSound(); });
  $("optReversed").addEventListener("change", (e) => { settings.reversed = e.target.checked; saveSettings(); renderSpreadButtons(); if (state.drawn.length) renderBoard(); });
  $("optZoom").addEventListener("input", (e) => { settings.zoom = Number(e.target.value); saveSettings(); applyZoom(); });
  $("btnResetDeck").addEventListener("click", () => {
    // 섞는 도중에 덱을 바꾸면 진행 중인 셔플이 끝나지 못해 버튼이 잠긴다
    if (state.busy || state.washing || state.cut) { toast(state.cut ? "3단 컷을 마친 뒤에 바꿀 수 있습니다" : "셔플을 마친 뒤에 바꿀 수 있습니다"); return; }
    if (!confirm("덱을 새 덱(정리된 순서, 모두 정방향)으로 바꿀까요? 지금까지의 섞인 상태가 사라집니다.")) return;
    if (!okToDiscard()) return;
    state.deck = factoryDeck(CARDS); saveDeck(); resetReadingArea(); newReading(); updateDeckInfo(); toast("새 덱으로 바꿨습니다");
  });
  syncSound();
  $("memoInput").addEventListener("input", saveDraft);
  $("questionInput").addEventListener("input", saveDraft);

  let resizeT = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { view.resize(); if (!$("secFan").classList.contains("hidden")) renderFan(); if (state.drawn.length) renderBoard(); }, 120);
  });

  // 안드로이드 뒤로 가기: 처리했으면 true
  window.tagomiBack = () => {
    if (!$("cardModal").classList.contains("hidden")) { closeModal(); return true; }
    if (nav.open) { closeNav(); return true; }
    if (state.view !== "viewReading") { showView("viewReading"); return true; }
    return false;
  };
}


// ---------------------------------------------------------------- 자동 업데이트 (안드로이드 앱에서만)
const bridge = window.TagomiAndroid;
const hasUpdater = !!(bridge && bridge.updateConfig);

function loadUpdateConfig() {
  if (!hasUpdater) {
    $("updWebOnly").classList.remove("hidden");
    $("updControls").classList.add("hidden");
    $("updVersion").textContent = `버전 ${APP_VERSION}`;
    return;
  }
  let c = {};
  try { c = JSON.parse(bridge.updateConfig()); } catch (e) { /* 무시 */ }
  $("updVersion").textContent = `설치된 버전 ${c.version || "?"}`;
  $("appVersion").textContent = `버전 ${c.version || APP_VERSION}`;
  $("updAuto").checked = c.auto !== false;
  if (c.lastCheck) {
    const d = new Date(c.lastCheck);
    $("updStatus").textContent = `마지막 확인: ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

const fmtMB = (n) => (n / 1048576).toFixed(1) + "MB";

// 안드로이드가 결과를 이 함수로 알려 준다
window.onTagomiUpdate = (event, d) => {
  if (event === "check") {
    loadUpdateConfig();
    if (d.state === "available") {
      $("bannerVersion").textContent = d.version;
      $("bannerNotes").textContent = (d.notes || "").trim() || "변경 내용이 적혀 있지 않습니다.";
      $("bannerProgress").textContent = d.size ? fmtMB(d.size) : "";
      $("updateBanner").classList.remove("hidden");
      $("updStatus").textContent = `새 버전 ${d.version}이 있습니다. 위 알림에서 [업데이트]를 누르세요.`;
      if (!d.quiet) { showView("viewReading"); }
    } else if (d.state === "none") {
      if (!d.quiet) toast("최신 버전입니다");
      $("updStatus").textContent = `최신 버전입니다 (${d.version})`;
    } else if (d.state === "busy") {
      toast(d.message);
      $("updStatus").textContent = d.message;
    } else if (d.state === "error") {
      if (!d.quiet) toast("업데이트 확인 실패");
      $("updStatus").textContent = d.message || "업데이트 확인 실패";
    }
    $("btnUpdCheck").disabled = false;
  } else if (event === "install") {
    const btn = $("btnBannerInstall");
    if (d.state === "progress") { $("bannerProgress").textContent = `내려받는 중 ${d.pct}%`; btn.disabled = true; }
    else if (d.state === "installing" || d.state === "confirm") { $("bannerProgress").textContent = "설치 창을 확인하세요"; btn.disabled = false; }
    else if (d.state === "done") { $("bannerProgress").textContent = "설치 완료"; }
    else if (d.state === "permission") { $("bannerProgress").textContent = ""; btn.disabled = false; toast("설치 허용을 켠 뒤 다시 누르세요"); }
    else if (d.state === "error") { $("bannerProgress").textContent = ""; btn.disabled = false; toast(d.message || "업데이트 실패"); $("updStatus").textContent = d.message || ""; }
  }
};

function bindUpdater() {
  $("btnUpdCheck").addEventListener("click", () => {
    if (!hasUpdater) return;
    $("btnUpdCheck").disabled = true;
    $("updStatus").textContent = "확인 중…";
    bridge.checkUpdate();
  });
  $("updAuto").addEventListener("change", () => { if (hasUpdater) bridge.setUpdateAuto($("updAuto").checked); });
  $("btnBannerClose").addEventListener("click", () => $("updateBanner").classList.add("hidden"));
  $("btnBannerInstall").addEventListener("click", () => { if (hasUpdater) { $("btnBannerInstall").disabled = true; $("bannerProgress").textContent = "준비 중…"; bridge.installUpdate(); } });
  loadUpdateConfig();
}

// ---------------------------------------------------------------- 타곰이 해석 네비게이터
const nav = { open: false, steps: [], i: 0, src: null, talkT: 0, chat: [] };

function currentNavSource() {
  return { sp: getSpread(state.spreadKey), items: state.drawn, reversedOn: settings.reversed, question: $("questionInput").value.trim(), rec: null, root: $("boardLayout") };
}

function openNav(src) {
  nav.src = src;
  nav.steps = buildGuide(src.sp, src.items, CARD, { reversedOn: src.reversedOn, question: src.question });
  nav.i = 0;
  nav.chat = [];
  nav.open = true;
  nav.inChat = false;
  $("navSheet").classList.remove("hidden");
  renderNavChips();
  document.body.style.paddingBottom = $("navSheet").offsetHeight + "px";
  renderNavStep();
}

// 카드를 더 뒤집었을 때: 같은 자리에 머물며 안내를 다시 만든다
function refreshNav() {
  const title = nav.steps[nav.i]?.title;
  nav.inChat = false;
  nav.steps = buildGuide(nav.src.sp, nav.src.items, CARD, { reversedOn: nav.src.reversedOn, question: currentNavSource().question });
  const j = nav.steps.findIndex((s) => s.title === title);
  nav.i = j >= 0 ? j : Math.min(nav.i, nav.steps.length - 1);
  renderNavStep(false);
}

function closeNav() {
  nav.open = false;
  clearTimeout(nav.talkT);
  $("navSheet").classList.add("hidden");
  document.body.style.paddingBottom = "";
  document.querySelectorAll(".nav-focus, .nav-dimmed").forEach((el) => el.classList.remove("nav-focus", "nav-dimmed"));
}

function setBearMood(el, mood, talkMs = 0) {
  el.className = el.className.replace(/\bmood-\w+|\bis-talking\b/g, "").trim() + (mood ? ` mood-${mood}` : "");
  if (talkMs) {
    el.classList.add("is-talking");
    clearTimeout(nav.talkT);
    nav.talkT = setTimeout(() => el.classList.remove("is-talking"), talkMs);
  }
}

function renderNavStep(animate = true) {
  const st = nav.steps[nav.i];
  if (!st) return;
  $("navTitle").textContent = st.title;
  $("navCount").textContent = `${nav.i + 1} / ${nav.steps.length}`;
  const bub = $("navBubble");
  bub.innerHTML = st.html;
  bub.scrollTop = 0;
  if (animate) { bub.classList.remove("nav-step-in"); void bub.offsetWidth; bub.classList.add("nav-step-in"); }
  const textLen = bub.textContent.length;
  setBearMood($("navBear"), st.mood === "talk" ? "" : st.mood, animate ? Math.min(2600, 400 + textLen * 18) : 0);
  $("btnNavPrev").disabled = nav.i === 0;
  const last = nav.i === nav.steps.length - 1;
  $("btnNavNext").textContent = last ? "다 읽었어요 ✓" : "다음 ▶";
  // 보드에서 해당 카드 강조
  const root = nav.src.root;
  root?.querySelectorAll(".board-slot").forEach((el) => el.classList.remove("nav-focus", "nav-dimmed"));
  if (root && st.focus != null) {
    const slot = root.querySelector(`[data-flip="${st.focus}"]`)?.closest(".board-slot");
    if (slot) {
      root.querySelectorAll(".board-slot").forEach((el) => el.classList.toggle("nav-dimmed", el !== slot));
      slot.classList.add("nav-focus");
      const r = slot.getBoundingClientRect();
      const sheetTop = window.innerHeight - $("navSheet").offsetHeight;
      if (r.top < 60 || r.bottom > sheetTop - 10) {
        window.scrollBy({ top: r.top - Math.max(70, (sheetTop - r.height) / 2), behavior: "smooth" });
      }
    }
  }
  document.body.style.paddingBottom = $("navSheet").offsetHeight + "px";
  if (animate) fx.tick();
}

function renderNavChips() {
  const asks = QUICK_ASKS.filter((a) => a !== "상대 마음은?" || ["relationship", "love7"].includes(nav.src.sp.key) || nav.steps.analysis?.q.type === "mind");
  $("navChips").innerHTML = asks.map((a) => `<button type="button" class="nav-chip" data-ask="${esc(a)}">${esc(a)}</button>`).join("");
}

function askNav(text) {
  const t = text.trim();
  if (!t) return;
  const src = nav.src;
  const res = reply(nav.steps.analysis, t, { CARD, items: src.items, sp: src.sp, opts: { reversedOn: src.reversedOn, question: src.question }, focus: nav.steps[nav.i]?.focus });
  nav.chat.push({ q: t, html: res.html });
  $("navTitle").textContent = "타곰이와 대화";
  $("navCount").textContent = "";
  const bub = $("navBubble");
  bub.innerHTML = `<div class="nav-me">나: ${esc(t)}</div><div>${res.html}</div>`;
  bub.scrollTop = 0;
  bub.classList.remove("nav-step-in"); void bub.offsetWidth; bub.classList.add("nav-step-in");
  setBearMood($("navBear"), res.mood === "talk" ? "" : res.mood, Math.min(2600, 400 + bub.textContent.length * 18));
  const root = src.root;
  root?.querySelectorAll(".board-slot").forEach((el) => el.classList.remove("nav-focus", "nav-dimmed"));
  if (root && res.focus != null) {
    const slot = root.querySelector(`[data-flip="${res.focus}"]`)?.closest(".board-slot");
    if (slot) { root.querySelectorAll(".board-slot").forEach((el) => el.classList.toggle("nav-dimmed", el !== slot)); slot.classList.add("nav-focus"); }
  }
  $("btnNavNext").textContent = nav.i === nav.steps.length - 1 ? "다 읽었어요 ✓" : "안내 계속 ▶";
  $("btnNavPrev").disabled = false;
  nav.inChat = true;
  fx.tick();
}

function navMemo() {
  let text = `🐻‍❄️ 타곰이 해석 안내\n${guideText(nav.steps)}`;
  if (nav.chat.length) text += "\n\n■ 타곰이와 나눈 대화\n" + nav.chat.map((c) => `나: ${c.q}\n타곰이: ${guideText([{ title: "", html: c.html }]).replace(/^■ \n/, "")}`).join("\n\n");
  if (nav.src.rec) {
    const list = store.get(K.history, []);
    const rec = list.find((x) => x.id === nav.src.rec.id);
    if (!rec) return;
    rec.memo = (rec.memo ? rec.memo + "\n\n" : "") + text;
    if (!store.set(K.history, list)) return;
    // 지금 보고 있는 리딩과 같은 기록이면 리딩 노트의 메모에도 더한다 (다음 저장 때 지워지지 않게)
    if (rec.id === state.savedId) {
      const cur = $("memoInput").value.trim();
      $("memoInput").value = cur === state.savedMemo ? rec.memo : (cur ? cur + "\n\n" : "") + text;
      state.savedMemo = rec.memo;
      saveDraft();
    }
    renderHistory();
    closeNav();
    toast("기록의 메모에 담았습니다");
    return;
  }
  const m = $("memoInput");
  m.value = (m.value.trim() ? m.value.trim() + "\n\n" : "") + text;
  const max = m.maxLength > 0 ? m.maxLength : 20000;
  const cut = m.value.length > max;
  if (cut) m.value = m.value.slice(0, max);
  saveDraft();
  closeNav();
  m.scrollIntoView({ behavior: "smooth", block: "center" });
  toast(cut ? `메모가 ${max.toLocaleString()}자를 넘어 뒷부분은 담지 못했습니다` : "메모에 담았습니다. 내 생각을 덧붙여 보세요");
}

function bindNav() {
  $("navInviteBear").innerHTML = bearSVG();
  $("navBear").innerHTML = bearSVG();
  setBearMood($("navInviteBear"), "wave");
  $("btnNavStart").addEventListener("click", () => openNav(currentNavSource()));
  $("btnNavClose").addEventListener("click", closeNav);
  $("btnNavPrev").addEventListener("click", () => {
    if (nav.inChat) { nav.inChat = false; renderNavStep(); return; }
    if (nav.i > 0) { nav.i--; renderNavStep(); }
  });
  $("btnNavNext").addEventListener("click", () => {
    if (nav.inChat) { nav.inChat = false; if (nav.i < nav.steps.length - 1) nav.i++; else { closeNav(); return; } renderNavStep(); return; }
    if (nav.i < nav.steps.length - 1) { nav.i++; renderNavStep(); } else closeNav();
  });
  $("navChips").addEventListener("click", (e) => { const c = e.target.closest("[data-ask]"); if (c) askNav(c.dataset.ask); });
  $("navAskForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $("navAsk").value; $("navAsk").value = ""; $("navAsk").blur(); askNav(v); });
  $("btnNavMemo").addEventListener("click", navMemo);
  $("navBear").addEventListener("click", () => setBearMood($("navBear"), "cast", 600));
}

// ---------------------------------------------------------------- 시작
bind();
bindNav();
bindUpdater();
if (!hasUpdater) $("appVersion").textContent = `버전 ${APP_VERSION}`;
renderSpreadButtons();
showView("viewReading");
applyZoom();
updateDeckInfo();
setButtons();
updateMix(0);
if (!store.get(K.deck, null)) setTableText("새 덱이 테이블 가운데에 놓여 있습니다", "처음 상태의 덱은 순서대로 정리되어 있고 모두 정방향입니다. 충분히 섞어 주세요.");
restoreDraft();
