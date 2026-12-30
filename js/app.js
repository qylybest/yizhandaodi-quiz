(() => {
  const KEYS = {
    wrong: "yizhandaodi_wrong",
    stats: "yizhandaodi_stats",
    seen: "yizhandaodi_seen",
  };

  const LETTERS = ["A", "B", "C", "D"];

  const state = {
    view: "home",
    mode: null, // challenge | practice | review | expand | bank
    queue: [],
    index: 0,
    streak: 0,
    correctCount: 0,
    answered: false,
    lastChoice: null,
    selectedCat: "全部",
    filterCat: "全部",
    detailId: null,
    practiceTotal: 10,
    expandRound: null,
  };

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getWrong() {
    return new Set(loadJSON(KEYS.wrong, []));
  }

  function setWrong(set) {
    saveJSON(KEYS.wrong, [...set]);
  }

  function getStats() {
    return loadJSON(KEYS.stats, {
      answered: 0,
      correct: 0,
      bestStreak: 0,
      sessions: 0,
    });
  }

  function bumpStats(patch) {
    const s = { ...getStats(), ...patch };
    saveJSON(KEYS.stats, s);
    return s;
  }

  function markSeen(id) {
    const seen = new Set(loadJSON(KEYS.seen, []));
    seen.add(id);
    saveJSON(KEYS.seen, [...seen]);
  }

  function bank() {
    const merged = [...(window.QUESTION_BANK || []), ...(window.DAILY_BANK || [])];
    const ids = new Set();
    return merged.filter((q) => {
      if (ids.has(q.id)) return false;
      ids.add(q.id);
      return true;
    });
  }

  function latestDailyBatch() {
    const daily = window.DAILY_BANK || [];
    if (!daily.length) return { date: null, list: [] };
    const date = daily.reduce((m, q) => (q.addedOn > m ? q.addedOn : m), "");
    return { date, list: daily.filter((q) => q.addedOn === date) };
  }

  function categories() {
    return ["全部", ...new Set(bank().map((q) => q.category))];
  }

  function stars(n) {
    return `${"★".repeat(n)}${"☆".repeat(3 - n)}`;
  }

  function filterByCat(list, cat) {
    if (!cat || cat === "全部") return list;
    return list.filter((q) => q.category === cat);
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function showView(name) {
    state.view = name;
    $$(".view").forEach((v) => v.classList.toggle("active", v.dataset.view === name));
    renderTopStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderTopStats() {
    const s = getStats();
    const wrong = getWrong().size;
    $("#chip-answered").innerHTML = `作答 <strong>${s.answered}</strong>`;
    $("#chip-accuracy").innerHTML = `正确率 <strong>${
      s.answered ? Math.round((s.correct / s.answered) * 100) : 0
    }%</strong>`;
    $("#chip-streak").innerHTML = `最长连对 <strong>${s.bestStreak}</strong>`;
    $("#chip-wrong").innerHTML = `错题 <strong>${wrong}</strong>`;
  }

  function todayLocal() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  }

  function renderHome() {
    const { date, list } = latestDailyBatch();
    const badge = $("#daily-badge");
    const desc = $("#daily-desc");
    if (date) {
      const today = todayLocal();
      badge.textContent = date === today ? `今日 ${list.length} 题` : `${list.length} 题`;
      desc.textContent =
        date === today
          ? `今天新上 ${list.length} 道题，做完再走。`
          : `最近一批：${date} 上新 ${list.length} 题。`;
    } else {
      badge.textContent = "";
    }

    const cats = categories();
    const catWrap = $("#cat-list");
    catWrap.innerHTML = cats
      .map(
        (c) =>
          `<button type="button" class="cat-pill${
            state.selectedCat === c ? " active" : ""
          }" data-cat="${c}">${c} · ${
            c === "全部" ? bank().length : bank().filter((q) => q.category === c).length
          }题</button>`
      )
      .join("");

    const poolSize = filterByCat(bank(), state.selectedCat).length;
    const practiceCount = Math.min(state.practiceTotal, poolSize);
    const challengeDesc = $("#challenge-desc");
    const practiceDesc = $("#practice-desc");
    if (challengeDesc) {
      challengeDesc.textContent =
        state.selectedCat === "全部"
          ? "答对继续，答错即止。看看你能一站走到第几题。"
          : `只从「${state.selectedCat}」出题，共 ${poolSize} 题。答对继续，答错即止。`;
    }
    if (practiceDesc) {
      practiceDesc.textContent =
        state.selectedCat === "全部"
          ? `随机抽 ${practiceCount} 题完整作答，看正确率与薄弱点。`
          : `从「${state.selectedCat}」抽 ${practiceCount} 题，看正确率与薄弱点。`;
    }

    catWrap.onclick = (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.selectedCat = btn.dataset.cat;
      renderHome();
    };

    showView("home");
  }

  function startChallenge() {
    const pool = filterByCat(bank(), state.selectedCat);
    if (!pool.length) {
      toast("该分类暂无题目");
      return;
    }
    state.mode = "challenge";
    state.queue = shuffle(pool);
    state.index = 0;
    state.streak = 0;
    state.correctCount = 0;
    state.answered = false;
    state.lastChoice = null;
    bumpStats({ sessions: getStats().sessions + 1 });
    renderQuiz();
  }

  function startPractice() {
    const pool = filterByCat(bank(), state.selectedCat);
    if (!pool.length) {
      toast("该分类暂无题目");
      return;
    }
    state.mode = "practice";
    state.queue = shuffle(pool).slice(0, Math.min(state.practiceTotal, pool.length));
    state.index = 0;
    state.streak = 0;
    state.correctCount = 0;
    state.answered = false;
    state.lastChoice = null;
    bumpStats({ sessions: getStats().sessions + 1 });
    renderQuiz();
  }

  function startDaily() {
    const { date, list } = latestDailyBatch();
    if (!list.length) {
      toast("暂无每日新题");
      return;
    }
    state.mode = "daily";
    state.dailyDate = date;
    state.queue = shuffle(list);
    state.index = 0;
    state.streak = 0;
    state.correctCount = 0;
    state.answered = false;
    state.lastChoice = null;
    bumpStats({ sessions: getStats().sessions + 1 });
    renderQuiz();
  }

  function startReview() {
    const wrong = getWrong();
    const pool = bank().filter((q) => wrong.has(q.id));
    if (!pool.length) {
      toast("错题本是空的，先去挑战几题吧");
      return;
    }
    state.mode = "review";
    state.queue = shuffle(pool);
    state.index = 0;
    state.streak = 0;
    state.correctCount = 0;
    state.answered = false;
    state.lastChoice = null;
    renderQuiz();
  }

  function currentQ() {
    return state.queue[state.index];
  }

  function progressPct() {
    if (state.mode === "challenge") {
      return Math.min(100, (state.streak / Math.max(state.queue.length, 1)) * 100);
    }
    return ((state.index + (state.answered ? 1 : 0)) / state.queue.length) * 100;
  }

  function paintFeedback(q, choice, ok) {
    $$(".option").forEach((el) => {
      el.disabled = true;
      const i = +el.dataset.i;
      el.classList.toggle("correct", i === q.answer);
      el.classList.toggle("wrong", i === choice && !ok);
    });

    const fb = $("#feedback");
    fb.className = `feedback show ${ok ? "ok" : "bad"}`;
    fb.innerHTML = `
      <div class="exp-title">${ok ? "回答正确" : "回答错误"} · 答案 ${LETTERS[q.answer]}</div>
      <p>${q.explanation}</p>
      <div class="feedback-actions">
        <button type="button" class="btn btn-gold" id="btn-expand-now">知识拓展</button>
        <button type="button" class="btn btn-primary" id="btn-next">${
          !ok && state.mode === "challenge"
            ? "查看成绩"
            : state.index >= state.queue.length - 1
              ? "查看成绩"
              : "下一题"
        }</button>
      </div>
    `;

    $("#btn-expand-now").onclick = () => openExpand(q.id, true);
    $("#btn-next").onclick = () => nextAfterAnswer(ok);

    $("#quiz-streak").textContent = state.streak ? `连对 ${state.streak}` : "";
    $("#quiz-streak").classList.toggle("streak", state.streak > 0);
    $("#progress-bar").style.width = `${progressPct()}%`;
  }

  function renderQuiz(options = {}) {
    const restore = Boolean(options.restore);
    const q = currentQ();
    if (!q) {
      renderResult();
      return;
    }

    showView("quiz");
    const metaLabel =
      state.mode === "challenge"
        ? "冲关模式 · 答错即止"
        : state.mode === "review"
          ? "错题复习"
          : state.mode === "daily"
            ? `每日上新 · ${state.dailyDate}`
            : `练习模式 · ${state.queue.length} 题`;

    $("#quiz-mode-label").textContent = metaLabel;
    $("#quiz-progress-label").textContent =
      state.mode === "challenge"
        ? `当前连对 ${state.streak}`
        : `第 ${state.index + 1} / ${state.queue.length} 题`;
    $("#quiz-streak").textContent = state.streak ? `连对 ${state.streak}` : "";
    $("#quiz-streak").classList.toggle("streak", state.streak > 0);
    $("#progress-bar").style.width = `${progressPct()}%`;

    $("#q-category").textContent = `${q.category} · 难度 ${stars(q.difficulty)}`;
    $("#q-text").textContent = q.question;

    const opts = $("#options");
    opts.innerHTML = q.options
      .map(
        (opt, i) => `
      <button type="button" class="option" data-i="${i}">
        <span class="key">${LETTERS[i]}</span>
        <span>${opt}</span>
      </button>`
      )
      .join("");

    if (restore && state.answered && state.lastChoice != null) {
      paintFeedback(q, state.lastChoice, state.lastChoice === q.answer);
      return;
    }

    const fb = $("#feedback");
    fb.className = "feedback";
    fb.innerHTML = "";
    state.answered = false;
    state.lastChoice = null;

    opts.onclick = (e) => {
      const btn = e.target.closest(".option");
      if (!btn || state.answered) return;
      onAnswer(+btn.dataset.i);
    };
  }

  function onAnswer(choice) {
    const q = currentQ();
    if (!q || state.answered) return;
    state.answered = true;
    state.lastChoice = choice;
    markSeen(q.id);

    const ok = choice === q.answer;
    const wrongSet = getWrong();
    const stats = getStats();

    bumpStats({
      answered: stats.answered + 1,
      correct: stats.correct + (ok ? 1 : 0),
      bestStreak: Math.max(stats.bestStreak, ok ? state.streak + 1 : state.streak),
    });

    if (ok) {
      state.streak += 1;
      state.correctCount += 1;
      if (state.mode === "review") {
        wrongSet.delete(q.id);
        setWrong(wrongSet);
      }
    } else {
      wrongSet.add(q.id);
      setWrong(wrongSet);
    }

    paintFeedback(q, choice, ok);
    renderTopStats();
  }

  function nextAfterAnswer(ok) {
    if (state.mode === "challenge" && !ok) {
      renderResult();
      return;
    }
    if (state.index >= state.queue.length - 1) {
      renderResult();
      return;
    }
    state.index += 1;
    state.answered = false;
    state.lastChoice = null;
    renderQuiz();
  }

  function renderResult() {
    showView("result");
    const total =
      state.mode === "challenge" ? state.streak : state.queue.length;
    const dailyIsToday = state.mode === "daily" && state.dailyDate === todayLocal();
    const title =
      state.mode === "challenge"
        ? state.streak === 0
          ? "首题未过，再接再厉"
          : `一站连对 ${state.streak} 题`
        : state.mode === "review"
          ? "错题复习完成"
          : state.mode === "daily"
            ? dailyIsToday
              ? "今日新题打卡完成"
              : `${state.dailyDate || "最近一批"} 这批新题已做完`
            : "本轮练习结束";

    $("#result-title").textContent = title;
    $("#result-again").textContent =
      state.mode === "daily" && !dailyIsToday ? "再做这批" : "再来一轮";
    $("#result-big").textContent =
      state.mode === "challenge" ? String(state.streak) : `${state.correctCount}/${total || state.queue.length}`;
    $("#result-sub").textContent =
      state.mode === "challenge"
        ? `题库共 ${state.queue.length} 题可挑战 · 最长纪录 ${getStats().bestStreak}`
        : `正确 ${state.correctCount} 题 · 正确率 ${
            state.queue.length
              ? Math.round((state.correctCount / state.queue.length) * 100)
              : 0
          }%`;
  }

  function renderBank() {
    showView("bank");
    state.filterCat = state.filterCat || "全部";
    const q = ($("#bank-search").value || "").trim();
    const cats = categories();
    $("#bank-filters").innerHTML = cats
      .map(
        (c) =>
          `<button type="button" class="cat-pill${
            state.filterCat === c ? " active" : ""
          }" data-fcat="${c}">${c} · ${
            c === "全部" ? bank().length : bank().filter((q) => q.category === c).length
          }题</button>`
      )
      .join("");

    let list = filterByCat(bank(), state.filterCat);
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter((item) => {
        const hay = [
          item.question,
          item.category,
          item.explanation,
          item.expansion?.title || "",
          ...(item.options || []),
        ]
          .join("\n")
          .toLowerCase();
        return hay.includes(needle);
      });
    }

    $("#bank-count").textContent = `${list.length} 题`;
    $("#bank-list").innerHTML = list.length
      ? list
          .map(
            (item) => `
        <button type="button" class="list-item" data-qid="${item.id}">
          <div class="meta">${item.category} · 难度 ${stars(item.difficulty)}</div>
          <div class="title">${item.question}</div>
        </button>`
          )
          .join("")
      : `<div class="empty"><p>没有匹配的题目</p></div>`;

    $("#bank-filters").onclick = (e) => {
      const btn = e.target.closest("[data-fcat]");
      if (!btn) return;
      state.filterCat = btn.dataset.fcat;
      renderBank();
    };

    $("#bank-list").onclick = (e) => {
      const btn = e.target.closest("[data-qid]");
      if (!btn) return;
      openExpand(btn.dataset.qid, false);
    };
  }

  function renderWrongList() {
    showView("wrong");
    const wrong = getWrong();
    const list = bank().filter((q) => wrong.has(q.id));
    $("#wrong-count").textContent = `${list.length} 题`;
    if (!list.length) {
      $("#wrong-list").innerHTML = `
        <div class="empty">
          <p>暂无错题，保持这个节奏！</p>
          <button type="button" class="btn btn-primary" id="wrong-go-quiz">去冲关</button>
        </div>`;
      $("#wrong-go-quiz")?.addEventListener("click", startChallenge);
      return;
    }
    $("#wrong-list").innerHTML = list
      .map(
        (item) => `
      <button type="button" class="list-item" data-qid="${item.id}">
        <div class="meta">${item.category} · 难度 ${stars(item.difficulty)}</div>
        <div class="title">${item.question}</div>
      </button>`
      )
      .join("");
    $("#wrong-list").onclick = (e) => {
      const btn = e.target.closest("[data-qid]");
      if (!btn) return;
      openExpand(btn.dataset.qid, false);
    };
  }

  function renderExpandHub() {
    showView("expand-hub");
    const round = state.expandRound;
    const pool = round || filterByCat(bank(), state.selectedCat);
    const list = round ? shuffle(pool) : shuffle(pool).slice(0, Math.min(12, pool.length));
    const intro = $("#expand-hub-intro");
    if (intro) {
      intro.textContent = round
        ? state.mode === "daily"
          ? `${state.dailyDate} 这批新题的延伸阅读，共 ${pool.length} 题。`
          : state.mode === "review"
            ? `这轮错题复习的延伸阅读，共 ${pool.length} 题。`
            : state.mode === "challenge"
              ? `这轮冲关做过的题，共 ${pool.length} 题。`
              : `这轮练习的延伸阅读，共 ${pool.length} 题。`
        : state.selectedCat === "全部"
          ? "每道题都配有延伸阅读。也可从题库或答题反馈进入。"
          : `当前只看「${state.selectedCat}」，共 ${pool.length} 题。也可从题库或答题反馈进入。`;
    }
    $("#expand-hub-list").innerHTML = list.length
      ? list
          .map(
            (item) => `
      <button type="button" class="list-item" data-qid="${item.id}">
        <div class="meta">${item.category} · ${item.expansion.title}</div>
        <div class="title">${item.question}</div>
      </button>`
          )
          .join("")
      : `<div class="empty"><p>该分类暂无题目</p></div>`;
    $("#expand-hub-list").onclick = (e) => {
      const btn = e.target.closest("[data-qid]");
      if (!btn) return;
      openExpand(btn.dataset.qid, false);
    };
  }

  const CAT_COLORS = [
    "#c8102e", "#c9a227", "#0f7a4c", "#1f5fbf",
    "#7b3fa0", "#d96a1f", "#0e8b8b", "#8a5a2b",
    "#5b6b1f", "#b0356e",
  ];

  let graphChart = null;

  function buildGraphData(cat) {
    const list = filterByCat(bank(), cat);
    const cats = [...new Set(list.map((q) => q.category))];
    const allCats = [...new Set(bank().map((q) => q.category))];
    const colorOf = (c) => CAT_COLORS[allCats.indexOf(c) % CAT_COLORS.length];

    const nodes = [];
    const links = [];
    const tagNodes = new Map();

    cats.forEach((c) => {
      nodes.push({
        id: `cat:${c}`,
        name: c,
        symbolSize: 46,
        itemStyle: { color: colorOf(c) },
        label: { show: true, fontSize: 14, fontWeight: 700, color: "#fff", position: "inside" },
      });
    });

    list.forEach((q) => {
      const color = colorOf(q.category);
      nodes.push({
        id: `q:${q.id}`,
        name: q.expansion.title,
        symbolSize: 20,
        qid: q.id,
        itemStyle: { color, opacity: 0.85 },
        label: { show: false, fontSize: 11, color: "#3d4558", overflow: "truncate", width: 96 },
        tooltip: { formatter: `<b>${q.expansion.title}</b><br/>${q.question}<br/><i>点击查看解析与拓展</i>` },
      });
      links.push({ source: `cat:${q.category}`, target: `q:${q.id}`, lineStyle: { color, opacity: 0.35 } });

      q.expansion.related.forEach((tag) => {
        if (!tagNodes.has(tag)) {
          tagNodes.set(tag, {
            id: `t:${tag}`,
            name: tag,
            symbolSize: 10,
            itemStyle: { color: "#c9a227", opacity: 0.8 },
            label: { show: false, fontSize: 10, color: "#6e560e" },
          });
        }
        links.push({ source: `q:${q.id}`, target: `t:${tag}`, lineStyle: { color: "#c9a227", opacity: 0.25 } });
      });
    });

    return { nodes: [...nodes, ...tagNodes.values()], links };
  }

  function renderGraph() {
    showView("graph");
    state.graphCat = state.graphCat || "全部";

    $("#graph-filters").innerHTML = categories()
      .map((c) => {
        const count =
          c === "全部" ? bank().length : bank().filter((q) => q.category === c).length;
        return `<button type="button" class="cat-pill${
          state.graphCat === c ? " active" : ""
        }" data-gcat="${c}">${c} · ${count}题</button>`;
      })
      .join("");
    $("#graph-filters").onclick = (e) => {
      const btn = e.target.closest("[data-gcat]");
      if (!btn) return;
      state.graphCat = btn.dataset.gcat;
      renderGraph();
    };

    const el = $("#graph-canvas");
    if (typeof echarts === "undefined") {
      el.innerHTML =
        "<p style='padding:2rem;text-align:center;color:var(--muted)'>知识图谱需要联网加载图表库，请检查网络后刷新。</p>";
      return;
    }

    if (!graphChart) {
      graphChart = echarts.init(el);
      window.addEventListener("resize", () => graphChart && graphChart.resize());
      graphChart.on("click", (params) => {
        if (params.dataType === "node" && params.data.qid) {
          openExpand(params.data.qid, false);
        }
      });
    } else {
      graphChart.resize();
    }

    const { nodes, links } = buildGraphData(state.graphCat);
    graphChart.setOption(
      {
        tooltip: { confine: true },
        series: [
          {
            type: "graph",
            layout: "force",
            roam: true,
            draggable: true,
            data: nodes,
            links,
            force: { repulsion: 130, edgeLength: [35, 90], gravity: 0.08, friction: 0.2 },
            emphasis: { focus: "adjacency", label: { show: true }, lineStyle: { opacity: 0.8 } },
            lineStyle: { curveness: 0.1 },
            scaleLimit: { min: 0.4, max: 4 },
          },
        ],
      },
      true
    );
  }

  function openExpand(id, fromQuiz) {
    const q = bank().find((x) => x.id === id);
    if (!q) return;
    state.detailId = id;
    state._expandBack = fromQuiz ? "quiz" : state.view === "quiz" ? "quiz" : "expand-hub";
    if (!fromQuiz && state.view !== "quiz") {
      state._expandBack = state.view;
    }
    showView("expand");
    $("#expand-cat").textContent = q.category;
    $("#expand-q").textContent = q.question;
    $("#expand-answer").textContent = `正确答案：${LETTERS[q.answer]}. ${q.options[q.answer]}`;
    $("#expand-explain").textContent = q.explanation;
    $("#expand-title").textContent = q.expansion.title;
    $("#expand-body").textContent = q.expansion.body;
    $("#expand-related").innerHTML = q.expansion.related
      .map((t) => `<span>${t}</span>`)
      .join("");
  }

  function clearWrong() {
    if (!getWrong().size) {
      toast("错题本已空");
      return;
    }
    if (!confirm("确定清空全部错题记录？")) return;
    setWrong(new Set());
    toast("已清空错题本");
    renderWrongList();
    renderTopStats();
  }

  function resetProgress() {
    if (!confirm("将清除作答统计、错题与浏览记录，确定？")) return;
    localStorage.removeItem(KEYS.wrong);
    localStorage.removeItem(KEYS.stats);
    localStorage.removeItem(KEYS.seen);
    toast("学习进度已重置");
    renderHome();
  }

  function bind() {
    $("#go-home").addEventListener("click", renderHome);
    $("#btn-challenge").addEventListener("click", startChallenge);
    $("#btn-practice").addEventListener("click", startPractice);
    $("#btn-review").addEventListener("click", startReview);
    $("#btn-expand-hub").addEventListener("click", () => {
      state.expandRound = null;
      renderExpandHub();
    });
    $("#btn-daily").addEventListener("click", startDaily);
    $("#btn-graph").addEventListener("click", () => {
      state.graphCat = state.selectedCat;
      renderGraph();
    });
    $("#graph-back").addEventListener("click", renderHome);
    $("#btn-bank").addEventListener("click", () => {
      state.filterCat = state.selectedCat;
      $("#bank-search").value = "";
      renderBank();
    });
    $("#btn-wrong-page").addEventListener("click", renderWrongList);

    $("#quiz-quit").addEventListener("click", () => {
      if (state.answered || state.index > 0 || state.streak > 0) {
        if (!confirm("确定退出当前测验？")) return;
      }
      renderHome();
    });

    $("#result-again").addEventListener("click", () => {
      if (state.mode === "challenge") startChallenge();
      else if (state.mode === "review") startReview();
      else if (state.mode === "daily") startDaily();
      else startPractice();
    });
    $("#result-home").addEventListener("click", renderHome);
    $("#result-expand").addEventListener("click", () => {
      state.expandRound =
        state.mode === "challenge"
          ? state.queue.slice(0, state.index + 1)
          : state.queue.slice();
      renderExpandHub();
    });
    $("#result-wrong").addEventListener("click", renderWrongList);

    $("#bank-back").addEventListener("click", renderHome);
    $("#bank-search").addEventListener("input", () => renderBank());

    $("#wrong-back").addEventListener("click", renderHome);
    $("#wrong-start").addEventListener("click", startReview);
    $("#wrong-clear").addEventListener("click", clearWrong);

    $("#expand-hub-back").addEventListener("click", renderHome);
    $("#expand-hub-shuffle").addEventListener("click", renderExpandHub);

    $("#expand-back").addEventListener("click", () => {
      const back = state._expandBack || "home";
      if (back === "quiz" && currentQ()) renderQuiz({ restore: state.answered });
      else if (back === "bank") renderBank();
      else if (back === "wrong") renderWrongList();
      else if (back === "expand-hub") renderExpandHub();
      else if (back === "graph") renderGraph();
      else if (back === "result") renderResult();
      else renderHome();
    });

    $("#btn-reset").addEventListener("click", resetProgress);

    document.addEventListener("keydown", (e) => {
      if (state.view !== "quiz" || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (!state.answered) {
        const map = { a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3 };
        if (key in map) {
          e.preventDefault();
          onAnswer(map[key]);
        }
        return;
      }
      if (key === "enter" || key === " ") {
        e.preventDefault();
        $("#btn-next")?.click();
      }
    });
  }

  function init() {
    if (!bank().length) {
      document.body.innerHTML = "<p style='padding:2rem'>题库加载失败</p>";
      return;
    }
    bind();
    renderHome();

    window.addEventListener("dailybank:updated", () => {
      if (state.view === "home") renderHome();
      renderTopStats();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
