(() => {
  "use strict";
  const passages = Array.isArray(window.DEST_PASSAGES) ? window.DEST_PASSAGES : [];
  const $ = id => document.getElementById(id);
  const els = {
    modeGrid:$("modeGrid"), passage:$("passage"), title:$("passageTitle"), timer:$("timer"),
    progress:$("progressText"), input:$("typingInput"), start:$("startBtn"), reset:$("resetBtn"),
    status:$("status"), result:$("resultPanel"), poolCount:$("poolCount"), again:$("againBtn")
  };
  let mode = "practice", current = null, startedAt = 0, duration = 0, remaining = 0;
  let interval = null, running = false, finished = false, previousId = null;

  els.poolCount.textContent = passages.length;
  function formatTime(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
  }
  function choosePassage() {
    if (!passages.length) return null;
    let last = Number(localStorage.getItem("sky_dest_last_passage") || 0);
    let available = passages.filter(p => p.id !== last);
    if (!available.length) available = passages.slice();
    const chosen = available[Math.floor(Math.random()*available.length)];
    localStorage.setItem("sky_dest_last_passage", String(chosen.id));
    return chosen;
  }
  function setMode(next) {
    if (running) return;
    mode = next;
    document.querySelectorAll(".mode-card").forEach(b => b.classList.toggle("selected", b.dataset.mode === mode));
    els.status.textContent = mode === "practice" ? "Untimed practice selected." : `${Number(mode)/60}-minute test selected.`;
    els.timer.textContent = mode === "practice" ? "∞" : formatTime(Number(mode));
  }
  els.modeGrid.addEventListener("click", e => {
    const button = e.target.closest("[data-mode]");
    if (button) setMode(button.dataset.mode);
  });
  function clearClock() { if (interval) clearInterval(interval); interval = null; }
  function startTest() {
    clearClock();
    current = choosePassage();
    if (!current) { els.status.textContent = "Passages could not be loaded."; return; }
    duration = mode === "practice" ? 0 : Number(mode);
    remaining = duration;
    startedAt = Date.now();
    running = true; finished = false;
    els.title.textContent = current.title;
    els.passage.textContent = current.text;
    els.input.value = "";
    els.input.disabled = false;
    els.input.focus();
    els.start.disabled = true;
    els.reset.disabled = false;
    els.result.classList.add("hidden");
    els.status.textContent = "Test in progress. Type the passage shown above.";
    els.timer.textContent = duration ? formatTime(remaining) : "∞";
    updateProgress();
    if (duration) {
      interval = setInterval(() => {
        remaining = Math.max(0, duration - (Date.now()-startedAt)/1000);
        els.timer.textContent = formatTime(remaining);
        if (remaining <= 0) finish("Time limit reached.");
      }, 200);
    }
  }
  function updateProgress() {
    const typed = els.input.value.length;
    const total = current ? current.text.length : 0;
    els.progress.textContent = `${Math.min(typed,total)} / ${total}`;
  }
  function calculate() {
    const target = current.text;
    const typed = els.input.value;
    const checked = Math.min(typed.length,target.length);
    let correct = 0;
    for (let i=0;i<checked;i++) if (typed[i] === target[i]) correct++;
    const wrong = Math.max(0,typed.length-correct);
    const elapsedMinutes = Math.max((Date.now()-startedAt)/60000, 1/60);
    const gross = Math.round((typed.length/5)/elapsedMinutes);
    const accuracy = typed.length ? (correct/typed.length)*100 : 0;
    const net = Math.max(0,Math.round(gross*(accuracy/100)));
    return {typed:typed.length,correct,wrong,gross,net,accuracy};
  }
  function finish(reason) {
    if (!running || finished) return;
    finished = true; running = false; clearClock();
    els.input.disabled = true;
    els.start.disabled = false;
    els.start.textContent = "Start New Test";
    els.status.textContent = "Session completed.";
    const r = calculate();
    $("resultReason").textContent = reason;
    $("grossWpm").textContent = r.gross;
    $("netWpm").textContent = r.net;
    $("accuracy").textContent = r.accuracy.toFixed(1)+"%";
    $("correctChars").textContent = r.correct;
    $("wrongChars").textContent = r.wrong;
    $("typedChars").textContent = r.typed;
    els.result.classList.remove("hidden");
    els.result.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  els.input.addEventListener("input", () => {
    if (!running) return;
    updateProgress();
    if (els.input.value.length >= current.text.length) finish("Passage completed.");
  });
  els.start.addEventListener("click", startTest);
  els.reset.addEventListener("click", startTest);
  els.again.addEventListener("click", () => { els.result.classList.add("hidden"); startTest(); });
  setMode("practice");
  els.timer.textContent = "∞";
})();