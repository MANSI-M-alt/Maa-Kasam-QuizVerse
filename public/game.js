"use strict";
const app = document.querySelector("#app");
const sticker = (type, extra = "") => `<span class="sticker sticker-${type} ${extra}" aria-hidden="true"></span>`;
const verdicts = [
  ["0", "Bro, even the British left India with more cultural knowledge. 😭"],
  ["1–2", "Your Aadhaar card has been revoked."],
  ["3–4", "Desi by birth, NRI by behaviour."],
  ["5–6", "You know the dialogues, but Sharma ji ka beta (Mr. Sharma’s son) scored higher."],
  ["7", "Certified Chappal (Slipper) Survivor."],
  ["8", "Certified Indian Kid. Can identify approaching footsteps with 99% accuracy."],
  ["9", "Generational Trauma: Premium Edition."],
  ["10", "Final Boss: You now switch off fans in empty rooms and complain about the electricity bill."]
];
let player = "";
let run;
let code = "";
let token = "";
let polling;
let screen = "";
let rankReturn;
let hostRoom;
try { hostRoom = JSON.parse(sessionStorage.getItem("maa-kasam-host")); } catch {}

async function api(action, body) {
  const response = await fetch("/api/" + action, body ? {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  } : {});
  const data = await response.json();
  if (!response.ok) throw new Error(data.message);
  return data;
}
const roomState = code => api("state?code=" + encodeURIComponent(code));
function changeScreen(name) {
  clearTimeout(polling);
  screen = name;
}
function watch(name, roomCode, update) {
  const poll = async () => {
    try {
      const state = await roomState(roomCode);
      if (screen === name) update(state);
    } catch (error) {
      const status = document.querySelector("#room-status");
      if (screen === name && status) status.textContent = error.message;
    }
    if (screen === name) polling = setTimeout(poll,2200);
  };
  poll();
}
function focusHeading() {
  const heading = app.querySelector("h1,h2");
  heading.tabIndex = -1;
  heading.focus({preventScroll:true});
  window.scrollTo(0,0);
}
const boardButton = document.querySelector("#board");
function showHome() {
  changeScreen("home");
  run = null;
  code = "";
  token = "";
  app.innerHTML = `<section class="poster">
      ${sticker("showing","hero-showing")}${sticker("popcorn","hero-popcorn")}${sticker("reel","hero-reel")}${sticker("ticket","hero-ticket")}
      <div class="marquee" aria-hidden="true">माँ<br>कसम!</div>
      <div class="poster-copy"><span class="kicker">Quiz Wars presents</span><h1>Maa Kasam! <span class="title-translation">(I swear on my mom!)</span></h1>
      <p>Complete the Dialogue · 10 classic Indian-parent lines</p>
      <form class="entry"><label for="code">Enter the room code</label>
      <input id="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>
      <button class="primary">Continue</button></form><p id="room-status" role="status"></p></div></section>`;
  const codeInput = app.querySelector("#code");
  const scannedCode = new URLSearchParams(location.search).get("code");
  if (/^[0-9]{6}$/.test(scannedCode ?? "")) codeInput.value = scannedCode;
  app.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    const nextCode = codeInput.value;
    const status = app.querySelector("#room-status");
    const button = event.currentTarget.querySelector("button");
    button.disabled = true;
    try {
      const state = await roomState(nextCode);
      if (state.phase !== "lobby") throw new Error("This game has already started. Ask the host for a new code.");
      if (screen !== "home") return;
      code = nextCode;
      showName();
    } catch(error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  };
  focusHeading();
}
function showName() {
  changeScreen("name");
  app.innerHTML = `<section class="panel">${sticker("ticket","panel-sticker")}<span class="kicker">Room ${code}</span><h2>Enter your name</h2>
    <form class="entry"><label for="player">Name on the leaderboard</label>
    <input id="player" maxlength="30" autocomplete="nickname" required><button class="primary">Join game</button></form>
    <p id="room-status" role="status"></p><button class="ghost" data-home>Change code</button></section>`;
  app.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    const name = app.querySelector("#player").value.trim();
    const status = app.querySelector("#room-status");
    const button = event.currentTarget.querySelector("button");
    button.disabled = true;
    try {
      const joined = await api("join",{code,name});
      if (screen !== "name") return;
      player = name;
      token = joined.token;
      showWaiting();
    } catch(error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  };
  focusHeading();
}
function showWaiting() {
  changeScreen("waiting");
  app.innerHTML = `<section class="panel">${sticker("ticket","panel-sticker")}<span class="kicker">Room ${code}</span>
    <h2>You’re in!</h2><p id="room-status" role="status">Waiting for the host to start.</p></section>`;
  focusHeading();
  watch("waiting",code,state => {
    if (state.phase === "playing") start();
    if (state.phase === "revealed") showRanks(code,showHome);
  });
}
function start() {
  changeScreen("playing");
  run = {index:0,picks:[],score:0};
  showQuestion();
}
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i],result[j]] = [result[j],result[i]];
  }
  return result;
}
function showQuestion() {
  const [language,prompt,answers] = questions[run.index];
  const position = run.index + 1;
  const total = questions.length;
  const order = shuffle(answers.map((_,i) => i));
  app.innerHTML = `<section class="panel question-card">
    ${sticker("clapper","panel-sticker")}<div class="topline"><span class="kicker">Complete the Dialogue</span><span>${position} / ${total}</span></div>
    <div class="meter" role="progressbar" aria-label="Question progress" aria-valuenow="${position}" aria-valuemin="0" aria-valuemax="${total}"><div style="width:${position/total*100}%"></div></div>
    <div class="muted">${language}</div><h2>${prompt}</h2>
    <div class="answers">${order.map((index,display) => `<button class="option" data-answer="${index}"><span class="letter" aria-hidden="true">${"ABCD"[display]}</span><span>${answers[index]}</span></button>`).join("")}</div>
  </section>`;
  for (const button of app.querySelectorAll("[data-answer]")) {
    button.onclick = () => {
      run.picks.push(Number(button.dataset.answer));
      run.index++;
      if (run.index < total) showQuestion();
      else finish();
    };
  }
  focusHeading();
}
async function finish() {
  changeScreen("submitting");
  app.innerHTML = '<section class="panel"><h2>Submitting your score</h2><p id="room-status" role="status"></p><button id="retry" class="primary" hidden>Retry</button></section>';
  focusHeading();
  try {
    const result = await api("score",{code,token,picks:run.picks});
    if (screen !== "submitting") return;
    run.score = result.score;
    showResult();
  } catch(error) {
    if (screen !== "submitting") return;
    document.querySelector("#room-status").textContent = error.message;
    const retry = document.querySelector("#retry");
    retry.hidden = false;
    retry.onclick = finish;
  }
}
function showResult() {
  changeScreen("result");
  app.innerHTML = `<section class="panel result-card">${sticker("showing","panel-sticker")}
    <span class="kicker">Indian Parents – Quiz Results</span>
    <h2 id="player-score"></h2><p class="score">${run.score}/${questions.length}</p>
    <div class="actions"><button class="primary" id="standing">See where I stand</button>
    <button class="outline" id="live-ranks" disabled>Room leaderboard</button></div>
    <p id="room-status" role="status">Waiting for the host to reveal the leaderboard.</p></section>`;
  document.querySelector("#player-score").textContent = player + "’s score";
  document.querySelector("#standing").onclick = showVerdicts;
  document.querySelector("#live-ranks").onclick = () => showRanks(code,showResult);
  focusHeading();
  watch("result",code,state => {
    if (state.phase !== "revealed") return;
    document.querySelector("#live-ranks").disabled = false;
    document.querySelector("#room-status").textContent = "The room leaderboard is ready.";
    clearTimeout(polling);
  });
}
function showVerdicts() {
  changeScreen("verdicts");
  const selected = [0,1,1,2,2,3,3,4,5,6,7][run.score];
  app.innerHTML = `<section class="panel result-card">${sticker("ticket","panel-sticker")}
    <span class="kicker">Indian Parents – Quiz Results</span><h2>What every score means</h2>
    <table class="verdict-table"><thead><tr><th scope="col">Score</th><th scope="col">Verdict</th></tr></thead>
      <tbody>${verdicts.map(([range,line],i) => `<tr${i === selected ? ' class="your-verdict"' : ""}>
      <th scope="row">${range}</th><td>${line}${i === selected ? '<strong class="verdict-label">Your verdict</strong>' : ""}</td></tr>`).join("")}</tbody>
    </table><div class="actions"><button class="outline" id="back-score">Back to my score</button>
    </div></section>`;
  document.querySelector("#back-score").onclick = showResult;
  focusHeading();
}
function showRanks(roomCode,back) {
  changeScreen("ranks");
  rankReturn = back;
  app.innerHTML = `<section class="panel">${sticker("ticket","panel-sticker")}
    <span class="kicker">Room ${roomCode}</span><h2>Leaderboard</h2><p id="room-status" role="status">Loading scores…</p>
    <table class="board"><thead><tr><th>Rank</th><th>Player</th><th>Time</th><th>Score</th></tr></thead><tbody></tbody></table>
    <button class="ghost" id="ranks-back">Back</button></section>`;
  document.querySelector("#ranks-back").onclick = rankReturn;
  roomState(roomCode).then(state => {
    if (screen !== "ranks") return;
    document.querySelector("#room-status").textContent = state.ranks.length ? "Ranked by score, then fastest finish." : "No completed scores.";
    const body = app.querySelector("tbody");
    state.ranks.forEach((entry,i) => {
      const row = body.insertRow();
      for (const value of [i+1,entry.name,Math.round(entry.elapsed/1000)+"s",entry.score+"/"+questions.length]) {
        row.insertCell().textContent = value;
      }
    });
  }).catch(error => {
    if (screen === "ranks") document.querySelector("#room-status").textContent = error.message;
  });
  focusHeading();
}
function showHost() {
  changeScreen("host");
  if (!hostRoom) {
    app.innerHTML = '<section class="panel"><h2>Host a game</h2><p>Open a room and show the join code to your group.</p><button class="primary" id="create">Create room</button><p id="room-status" role="status"></p></section>';
    app.querySelector("#create").onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        hostRoom = await api("create",{});
        sessionStorage.setItem("maa-kasam-host",JSON.stringify(hostRoom));
        showHost();
      } catch(error) {
        document.querySelector("#room-status").textContent = error.message;
        button.disabled = false;
      }
    };
    focusHeading();
    return;
  }
  const room = hostRoom;
  app.innerHTML = `<section class="panel host-card">${sticker("showing","panel-sticker")}
    <span class="kicker">Host screen</span><h2>Join Quiz Wars</h2>
    <div class="join-poster"><img src="/join-qr.svg?code=${room.code}" width="190" height="190" alt="QR code to open Maa Kasam!">
    <div><p>Scan to join, or enter this code manually:</p><p class="room-code">${room.code}</p>
    <a href="/?code=${room.code}" target="_blank" rel="noopener">Open the player page</a></div></div>
    <p id="room-status" role="status">Connecting to the room…</p><ul id="names"></ul>
    <div class="actions"><button class="primary" id="host-action" disabled>Start game</button>
    <button class="ghost" id="new-room">New room</button></div></section>`;
  const status = document.querySelector("#room-status");
  const action = document.querySelector("#host-action");
  let busy = false;
  let phase;
  action.onclick = async () => {
    if (phase === "revealed") { showRanks(room.code,showHost); return; }
    busy = true;
    action.disabled = true;
    try {
      const next = await api(phase === "lobby" ? "start" : "reveal",room);
      if (screen === "host" && next.phase === "revealed") showRanks(room.code,showHost);
    } catch(error) { if (screen === "host") status.textContent = error.message; }
    finally { busy = false; }
  };
  document.querySelector("#new-room").onclick = () => {
    hostRoom = null;
    sessionStorage.removeItem("maa-kasam-host");
    showHost();
  };
  focusHeading();
  watch("host",room.code,state => {
    phase = state.phase;
    action.disabled = busy || (phase === "lobby" && state.joined === 0);
    action.textContent = phase === "lobby" ? "Start game" : phase === "playing" ? "Reveal leaderboard" : "Show leaderboard";
    status.textContent = phase === "lobby" ? `${state.joined} joined` : `${state.finished} of ${state.joined} finished`;
    if (phase === "playing" && state.finished < state.joined) status.textContent += " · Revealing now closes the game.";
    const names = document.querySelector("#names");
    names.replaceChildren(...state.names.map(name => {
      const item = document.createElement("li");
      item.textContent = name;
      return item;
    }));
  });
}
app.addEventListener("click",event => {
  if (event.target.closest("[data-home]")) showHome();
});
if (location.pathname === "/host") showHost();
else showHome();
