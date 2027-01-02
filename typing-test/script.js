(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = "sky_dest_progress_v3";
  const NEXT_KEY = "sky_dest_next_index";
  const passages = window.DEST_PASSAGES || window.passages || [];
  const els = {
    input:$("typingInput"), start:$("startBtn"), reset:$("resetBtn"), status:$("status"),
    result:$("resultPanel"), poolCount:$("poolCount"), again:$("againBtn"), submit:$("submitBtn"),
    passageSelect:$("passageSelect"), loadPassage:$("loadPassageBtn"), firstPassage:$("firstPassageBtn"),
    resume:$("resumeBtn"), saveNote:$("saveNote"), timer:$("timer"), title:$("passageTitle"),
    passage:$("passage"), progress:$("progressText")
  };
  let mode="practice", current=null, startedAt=0, duration=0, interval=null, running=false,
      finished=false, elapsedBaseMs=0, saved=readSaved();

  els.poolCount.textContent=passages.length;
  passages.forEach((p,i)=>{const o=document.createElement("option");o.value=String(p.id);o.textContent=`Passage ${i+1}: ${p.title}`;els.passageSelect.appendChild(o);});
  function readSaved(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");}catch(e){return null;}}
  function writeSaved(v){saved=v;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(v));els.saveNote.textContent="Progress automatically saved in this browser.";}catch(e){els.saveNote.textContent="Could not save progress in this browser.";}updateResume();}
  function updateResume(){els.resume.disabled=!(saved&&saved.status==="active"&&passages.some(p=>String(p.id)===String(saved.passageId)));}
  function fmt(s){s=Math.max(0,Math.ceil(s));return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}
  function idxOf(p){return passages.findIndex(x=>String(x.id)===String(p.id));}
  function nextPassage(){if(!passages.length)return null;let i=Number(localStorage.getItem(NEXT_KEY)||0)%passages.length;const p=passages[i];localStorage.setItem(NEXT_KEY,String((i+1)%passages.length));return p;}
  function setMode(m){
    if(running){els.status.textContent="Submit or finish this session before changing mode.";return;}
    mode=m;document.querySelectorAll(".mode-card").forEach(b=>b.classList.toggle("selected",b.dataset.mode===m));
    els.timer.textContent=m==="practice"?"∞":fmt(Number(m));
    els.status.textContent=(m==="practice"?"Practice Mode":`${Number(m)/60}-minute test`)+" selected. Start or resume a session.";
  }
  $("modeGrid").addEventListener("click",e=>{const b=e.target.closest("[data-mode]");if(b)setMode(b.dataset.mode);});
  function stopClock(){if(interval)clearInterval(interval);interval=null;}
  function show(p){current=p;els.title.textContent=p.title;els.passage.textContent=p.text;}
  function elapsed(){return elapsedBaseMs+(Date.now()-startedAt);}
  function saveActive(){if(!running||!current)return;const ms=elapsed();writeSaved({status:"active",passageId:current.id,typed:els.input.value,mode,duration,elapsedMs:ms,savedAt:Date.now()});}
  function updateProgress(){const n=els.input.value.length,t=current?current.text.length:0;els.progress.textContent=`${Math.min(n,t)} / ${t}`;}
  function begin(p,typed="",ms=0,m=mode){
    stopClock();current=p;mode=m;duration=m==="practice"?0:Number(m);elapsedBaseMs=ms;startedAt=Date.now();
    running=true;finished=false;show(p);els.input.value=typed;els.input.disabled=false;els.input.focus();
    els.start.disabled=true;els.start.textContent="Test in Progress";els.reset.disabled=false;els.submit.disabled=false;
    els.result.classList.add("hidden");els.status.textContent="Test in progress. Your work is autosaved.";
    updateProgress();els.timer.textContent=duration?fmt(duration-ms/1000):"∞";saveActive();
    if(duration)interval=setInterval(()=>{const left=Math.max(0,duration-elapsed()/1000);els.timer.textContent=fmt(left);if(left<=0)finish("Time limit reached.");},250);
  }
  function start(){const id=els.passageSelect.value;const p=id?passages.find(x=>String(x.id)===id):nextPassage();if(!p)return;begin(p);}
  function resume(){if(!saved||saved.status!=="active")return;const p=passages.find(x=>String(x.id)===String(saved.passageId));if(!p)return;setMode(saved.mode||"practice");begin(p,saved.typed||"",Number(saved.elapsedMs||0),saved.mode||"practice");}
  function words(s){return s.trim().split(/\s+/).filter(Boolean);}
  function normWord(w){return w.replace(/[.,!?;:"'“”‘’()[\]{}]/g,"").toLowerCase();}
  function tokenDiff(expected,actual){
    const a=words(expected),b=words(actual),n=a.length,m=b.length;
    const dp=Array.from({length:n+1},()=>Array(m+1).fill(0));
    for(let i=0;i<=n;i++)dp[i][0]=i;
    for(let j=0;j<=m;j++)dp[0][j]=j;
    for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
      const cost=normWord(a[i-1])===normWord(b[j-1])?0:1;
      dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+cost);
    }
    let i=n,j=m,full=0,half=0;
    while(i||j){
      if(i&&j&&normWord(a[i-1])===normWord(b[j-1])&&dp[i][j]===dp[i-1][j-1]){ 
        if(a[i-1]!==b[j-1]){
          const strip=x=>x.replace(/[A-Z]/g,"").replace(/[.,!?;:"'“”‘’()[\]{}]/g,"");
          if(strip(a[i-1])===strip(b[j-1]))half++;
          else half++;
        }
        i--;j--;continue;
      }
      if(i&&j&&dp[i][j]===dp[i-1][j-1]+1){
        const aa=normWord(a[i-1]),bb=normWord(b[j-1]);
        if(aa===bb)half++;else full++;
        i--;j--;continue;
      }
      if(i&&dp[i][j]===dp[i-1][j]+1){full++;i--;continue;}
      if(j&&dp[i][j]===dp[i][j-1]+1){full++;j--;continue;}
      break;
    }
    // Additional spacing and punctuation/case checks on the typed portion, conservatively counted as half mistakes.
    const min=Math.min(expected.length,actual.length);
    let spacingHalf=0;
    for(let k=0;k<min;k++){
      if(expected[k]!==actual[k] && (expected[k]===" " || actual[k]===" ")) spacingHalf++;
    }
    half=Math.max(half,Math.ceil(spacingHalf/2));
    const denominator=Math.max(1,Math.min(words(expected).length,words(actual).length));
    const errorPct=((full+half*0.5)/denominator)*100;
    return {full,half,errorPct,denominator};
  }
  // Treat repeated spaces as one separator for alignment. The first extra
  // space in each run is one error; further accidental presses are ignored,
  // and the next word is aligned normally instead of shifting the whole line.
  function normalizeTypedSpacing(raw){
    let text="", extraRuns=[], i=0;
    while(i<raw.length){
      const ch=raw[i];
      if(ch===" "){
        let j=i;while(j<raw.length&&raw[j]===" ")j++;
        text+=" ";if(j-i>1)extraRuns.push(text.length-1);
        i=j;
      }else{text+=ch;i++;}
    }
    return {text,extraRuns};
  }
  function calculate(){
    const target=current.text,raw=els.input.value,spacing=normalizeTypedSpacing(raw),typed=spacing.text;
    const lim=Math.min(target.length,typed.length);let correct=0;
    for(let i=0;i<lim;i++)if(target[i]===typed[i])correct++;
    const wrong=Math.max(0,typed.length-correct)+spacing.extraRuns.length;
    const mins=Math.max(elapsed()/60000,1/60);
    const gross=Math.round((raw.length/5)/mins);
    const accuracy=raw.length?Math.max(0,(correct-spacing.extraRuns.length)/raw.length*100):0;
    const net=Math.max(0,Math.round(gross*accuracy/100));
    const d=tokenDiff(target.slice(0,Math.max(typed.length,1)),typed);
    d.full+=spacing.extraRuns.length;d.errorPct=((d.full+d.half*0.5)/Math.max(1,d.denominator))*100;
    return {typed:raw.length,correct,wrong,gross,net,accuracy,...d};
  }
  function displayChar(c){return c===" "?" ":c==="\n"?"↵":c==="\t"?"TAB":c;}
  function renderReview(target,raw){
    const box=$("errorReviewText");box.replaceChildren();
    const spacing=normalizeTypedSpacing(raw),typed=spacing.text,extra=new Set(spacing.extraRuns);
    for(let i=0;i<typed.length;i++){
      const actual=typed[i],expected=target[i];
      if(expected!==undefined&&actual===expected)box.append(document.createTextNode(actual));
      else{
        const red=document.createElement("span");red.className="typing-error";red.textContent=displayChar(actual);box.append(red);
        if(expected!==undefined){const green=document.createElement("span");green.className="expected-char";green.textContent=" ["+displayChar(expected)+"]";box.append(green);}
      }
      if(extra.has(i)){const redSpace=document.createElement("span");redSpace.className="typing-error";redSpace.textContent="[SP]";box.append(redSpace);}
    }
    if(!raw.length)box.textContent="No characters were typed.";
  }
  function finish(reason){
    if(!running||finished)return;
    saveActive();finished=true;running=false;stopClock();els.input.disabled=true;els.submit.disabled=true;els.start.disabled=false;els.start.textContent="Start Next Passage";
    const r=calculate(),i=idxOf(current);if(i>=0)localStorage.setItem(NEXT_KEY,String((i+1)%passages.length));
    writeSaved({status:"completed",passageId:current.id,mode,result:r,completedAt:Date.now()});
    els.status.textContent="Session saved. Select another mode, repeat a passage, or continue to the next passage.";
    $("resultReason").textContent=reason;
    $("grossWpm").textContent=r.gross;$("netWpm").textContent=r.net;$("accuracy").textContent=r.accuracy.toFixed(1)+"%";
    $("correctChars").textContent=r.correct;$("wrongChars").textContent=r.wrong;$("typedChars").textContent=r.typed;
    $("fullMistakes").textContent=r.full;$("halfMistakes").textContent=r.half;$("errorPercent").textContent=r.errorPct.toFixed(2)+"%";
    updateQualifying(r.errorPct);renderReview(current.text,els.input.value);
    els.result.classList.remove("hidden");updateResume();els.result.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  function updateQualifying(errorPct){
    const limit=Number($("categorySelect").value);
    $("qualifyingNote").textContent=`Practice comparison only: estimated error ${errorPct.toFixed(2)}% vs selected category limit ${limit}%. SSC's published typing guidelines define full/half mistakes, but do not state this calculator's denominator/formula. This is NOT an official SSC pass/fail result.`;
  }
  $("categorySelect").addEventListener("change",()=>{const t=$("errorPercent").textContent;if(t)updateQualifying(parseFloat(t)||0);});
  els.input.addEventListener("input",()=>{if(!running)return;updateProgress();saveActive();if(els.input.value.length>=current.text.length)finish("Passage completed.");});
  els.start.addEventListener("click",start);
  els.reset.addEventListener("click",()=>{if(current&&running)begin(current,"",0,mode);else start();});
  els.submit.addEventListener("click",()=>finish("Test submitted before the time limit."));
  els.again.addEventListener("click",start);
  els.resume.addEventListener("click",resume);
  els.loadPassage.addEventListener("click",()=>{if(running){els.status.textContent="Submit the current session before changing passage.";return;}if(!els.passageSelect.value){els.status.textContent="Select a passage to repeat, or use Start Test for the next passage.";return;}start();});
  els.firstPassage.addEventListener("click",()=>{if(running){els.status.textContent="Submit the current session before restarting the sequence.";return;}localStorage.setItem(NEXT_KEY,"0");els.passageSelect.value="";start();});
  window.addEventListener("beforeunload",saveActive);
  updateResume();
  if(saved&&saved.status==="active"){const p=passages.find(x=>String(x.id)===String(saved.passageId));if(p){show(p);els.input.value=saved.typed||"";els.input.disabled=true;updateProgress();els.resume.disabled=false;els.status.textContent="Unfinished saved session found. Choose its mode and press Resume Saved Session.";els.timer.textContent=saved.mode==="practice"?"∞":fmt(saved.remaining||0);}}
  else els.timer.textContent="∞";
  setMode("practice");
})();