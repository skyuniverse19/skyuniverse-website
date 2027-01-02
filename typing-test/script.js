(() => {
  "use strict";
  const passages = Array.isArray(window.DEST_PASSAGES) ? window.DEST_PASSAGES : [];
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = "sky_dest_candidate_progress_v2";
  const els = {
    modeGrid:$ ("modeGrid"), passage:$ ("passage"), title:$ ("passageTitle"), timer:$ ("timer"),
    progress:$ ("progressText"), input:$ ("typingInput"), start:$ ("startBtn"), reset:$ ("resetBtn"),
    status:$ ("status"), result:$ ("resultPanel"), poolCount:$ ("poolCount"), again:$ ("againBtn"), submit:$ ("submitBtn"),
    passageSelect:$ ("passageSelect"), loadPassage:$ ("loadPassageBtn"), firstPassage:$ ("firstPassageBtn"), resume:$ ("resumeBtn"), saveNote:$ ("saveNote")
  };
  let mode = "practice", current = null, startedAt = 0, duration = 0, remaining = 0;
  let interval = null, running = false, finished = false, elapsedBaseMs = 0, selectedPassageId = null;
  let saved = readSaved();

  els.poolCount.textContent = passages.length;
  passages.forEach((p, i) => {
    const option = document.createElement("option");
    option.value = String(p.id);
    option.textContent = `Passage ${i + 1}: ${p.title}`;
    els.passageSelect.appendChild(option);
  });
  function readSaved() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (_) { return null; } }
  function writeSaved(data) { saved = data; try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) { els.saveNote.textContent = "Could not save progress in this browser."; } }
  function clearSaved() { saved = null; localStorage.removeItem(STORAGE_KEY); updateResumeButton(); }
  function updateResumeButton() { els.resume.disabled = !(saved && saved.status === "active" && passages.some(p => p.id === saved.passageId)); }
  function formatTime(seconds) { const s = Math.max(0, Math.ceil(seconds)); return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0"); }
  function passageIndex(p) { return passages.findIndex(x => x.id === p.id); }
  function nextPassage() {
    if (!passages.length) return null;
    // Cycle through the full passage bank; after the last passage, continue again from Passage 1.
    const next = Number(localStorage.getItem("sky_dest_next_index") || 0) % passages.length;
    const p = passages[next];
    localStorage.setItem("sky_dest_next_index", String((next + 1) % passages.length));
    return p;
  }
  function setMode(next) {
    if (running) { els.status.textContent = "Please submit or finish the current session before switching modes."; els.submit.focus(); return; }
    mode = next;
    document.querySelectorAll(".mode-card").forEach(b => b.classList.toggle("selected", b.dataset.mode === mode));
    const label = mode === "practice" ? "Practice Mode" : `${Number(mode)/60}-minute test`;
    els.status.textContent = `${label} selected. Start a new session or resume your saved session.`;
    els.timer.textContent = mode === "practice" ? "∞" : formatTime(Number(mode));
  }
  els.modeGrid.addEventListener("click", e => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); });
  function clearClock() { if (interval) clearInterval(interval); interval = null; }
  function showPassage(p) { current = p; els.title.textContent = p.title; els.passage.textContent = p.text; }
  function saveActive() {
    if (!running || !current) return;
    const elapsedMs = elapsedBaseMs + (Date.now() - startedAt);
    const left = duration ? Math.max(0, duration - elapsedMs/1000) : 0;
    writeSaved({status:"active", passageId:current.id, typed:els.input.value, mode, duration, elapsedMs, remaining:left, savedAt:Date.now()});
    els.saveNote.textContent = "Progress saved automatically on this browser.";
  }
  function begin(p, typed="", elapsed=0, chosenMode=mode) {
    clearClock(); current = p; mode = chosenMode; duration = mode === "practice" ? 0 : Number(mode);
    elapsedBaseMs = elapsed; startedAt = Date.now(); remaining = duration ? Math.max(0, duration-elapsed/1000) : 0;
    running = true; finished = false; showPassage(p);
    els.input.value = typed; els.input.disabled = false; els.input.focus();
    els.start.disabled = true; els.start.textContent = "Test in Progress"; els.reset.disabled = false; els.submit.disabled = false;
    els.result.classList.add("hidden"); els.status.textContent = "Test in progress. Your typing is being saved automatically.";
    els.timer.textContent = duration ? formatTime(remaining) : "∞"; updateProgress(); updateResumeButton(); saveActive();
    if (duration) interval = setInterval(() => {
      const elapsedNow = elapsedBaseMs + (Date.now()-startedAt);
      remaining = Math.max(0, duration-elapsedNow/1000); els.timer.textContent = formatTime(remaining);
      if (remaining <= 0) finish("Time limit reached.");
    }, 250);
  }
  function startTest() {
    const chosenId = els.passageSelect.value;
    let p;
    if (chosenId) { p = passages.find(x => String(x.id) === chosenId); }
    else { p = nextPassage(); }
    if (!p) { els.status.textContent = "Passages could not be loaded."; return; }
    clearSaved(); begin(p);
  }
  function resumeTest() {
    if (!saved || saved.status !== "active") return;
    const p = passages.find(x => x.id === saved.passageId);
    if (!p) { els.status.textContent = "Saved passage is unavailable."; return; }
    setMode(saved.mode || "practice");
    begin(p, saved.typed || "", Number(saved.elapsedMs || 0), saved.mode || "practice");
  }
  function updateProgress() {
    const typed = els.input.value.length, total = current ? current.text.length : 0;
    els.progress.textContent = `${Math.min(typed,total)} / ${total}`;
  }
  function calculate() {
    const target = current.text, typed = els.input.value, checked = Math.min(typed.length,target.length);
    let correct = 0; for (let i=0;i<checked;i++) if (typed[i] === target[i]) correct++;
    const wrong = Math.max(0,typed.length-correct);
    const elapsedMinutes = Math.max((elapsedBaseMs + (Date.now()-startedAt))/60000, 1/60);
    const gross = Math.round((typed.length/5)/elapsedMinutes);
    const accuracy = typed.length ? (correct/typed.length)*100 : 0;
    const net = Math.max(0,Math.round(gross*(accuracy/100)));
    return {typed:typed.length,correct,wrong,gross,net,accuracy};
  }
  function finish(reason) {
    if (!running || finished) return;
    saveActive(); finished = true; running = false; clearClock(); els.input.disabled = true; els.submit.disabled = true;
    els.start.disabled = false; els.start.textContent = "Start Next Passage"; els.reset.disabled = false;
    const r = calculate();
    // A submitted/completed passage is marked finished; the next start continues from the following passage.
    const idx = passageIndex(current); if (idx >= 0) localStorage.setItem("sky_dest_next_index", String((idx+1)%passages.length));
    writeSaved({status:"completed", passageId:current.id, mode, result:r, completedAt:Date.now()});
    els.status.textContent = "Saved. Start Test continues to the next passage; choose any passage above to repeat it. After the last passage, the sequence starts again from Passage 1.";
    $("resultReason").textContent = reason; $("grossWpm").textContent = r.gross; $("netWpm").textContent = r.net;
    $("accuracy").textContent = r.accuracy.toFixed(1)+"%"; $("correctChars").textContent = r.correct;
    $("wrongChars").textContent = r.wrong; $("typedChars").textContent = r.typed;
    renderErrorReview(current.text, els.input.value);
    els.result.classList.remove("hidden"); updateResumeButton(); els.result.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  function renderErrorReview(target, typed) {
    const box = $("errorReviewText");
    box.replaceChildren();
    const max = Math.max(target.length, typed.length);
    const visible = ch => ch === " " ? "␠" : ch === "\n" ? "↵" : ch;
    for (let i = 0; i < max; i++) {
      const expected = target[i];
      const actual = typed[i];
      if (actual === expected) {
        box.append(document.createTextNode(visible(actual)));
        continue;
      }
      if (actual === undefined) {
        const wrong = document.createElement("span");
        wrong.className = "typing-error missing-char";
        wrong.textContent = "[" + visible(expected) + "]";
        wrong.title = "Missing character";
        box.append(wrong);
      } else if (expected === undefined) {
        const wrong = document.createElement("span");
        wrong.className = "typing-error extra-char";
        wrong.textContent = visible(actual) + " [extra]";
        wrong.title = "Extra character; no character expected here";
        box.append(wrong);
      } else {
        const wrong = document.createElement("span");
        wrong.className = "typing-error wrong-char";
        wrong.textContent = visible(actual);
        wrong.title = "Incorrect character";
        const correct = document.createElement("span");
        correct.className = "expected-char";
        correct.textContent = " [" + visible(expected) + "]";
        correct.title = "Correct character";
        box.append(wrong, correct);
      }
    }
    if (!typed.length) box.textContent = "No characters were typed.";
  }

  els.input.addEventListener("input", () => {
    if (!running) return; updateProgress(); saveActive();
    if (els.input.value.length >= current.text.length) finish("Passage completed.");
  });
  els.start.addEventListener("click", startTest);
  els.reset.addEventListener("click", () => { if (current && running) { begin(current, "", 0, mode); } else startTest(); });
  els.submit.addEventListener("click", () => finish("Test submitted before the time limit."));
  els.again.addEventListener("click", startTest);
  els.resume.addEventListener("click", resumeTest);
  els.loadPassage.addEventListener("click", () => { if (running) { els.status.textContent = "Submit the current session before selecting or repeating another passage."; return; } if (!els.passageSelect.value) { els.status.textContent = "Choose a passage from the list to repeat it, or use Start Test for the next passage."; return; } startTest(); });
  els.firstPassage.addEventListener("click", () => { if (running) { els.status.textContent = "Submit the current session before restarting the passage sequence."; return; } localStorage.setItem("sky_dest_next_index", "0"); els.passageSelect.value = ""; startTest(); });
  window.addEventListener("beforeunload", saveActive);
  updateResumeButton();
  if (saved && saved.status === "active") {
    const p = passages.find(x => x.id === saved.passageId);
    if (p) { showPassage(p); els.input.value = saved.typed || ""; els.input.disabled = true; updateProgress(); els.resume.disabled = false; els.status.textContent = "An unfinished saved session was found. Select its mode and press Resume Saved Session."; els.timer.textContent = saved.mode === "practice" ? "∞" : formatTime(saved.remaining || 0); els.start.textContent = "Start Next Passage"; }
  } else { els.timer.textContent = "∞"; }
  setMode("practice");
})();
