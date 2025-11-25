const STORAGE_KEY = "cryptoTracker_state_v1";

const defaultState = {
  initialBalance: 0,
  trades: [],
  goals: {
    daily: 0,
    weekly: 0,
    monthly: 0,
  },
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultState };
    const parsed = JSON.parse(raw);
    return {
      ...defaultState,
      ...parsed,
      goals: { ...defaultState.goals, ...(parsed.goals || {}) },
    };
  } catch (e) {
    console.error("Failed to load state", e);
    return { ...defaultState };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// Date helpers
function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function isSameDay(dateStr, otherDate) {
  const d1 = new Date(dateStr + "T00:00:00");
  return (
    d1.getFullYear() === otherDate.getFullYear() &&
    d1.getMonth() === otherDate.getMonth() &&
    d1.getDate() === otherDate.getDate()
  );
}

function isSameWeek(dateStr, refDate) {
  const d = new Date(dateStr + "T00:00:00");
  const oneDay = 24 * 60 * 60 * 1000;
  const day = refDate.getDay() || 7; // Monday-based
  const monday = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate() - day + 1
  );
  const sunday = new Date(monday.getTime() + 6 * oneDay);
  return d >= monday && d <= sunday;
}

function isSameMonth(dateStr, refDate) {
  const d = new Date(dateStr + "T00:00:00");
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth()
  );
}

// PnL calculation
function calculateTradePnl(trade) {
  const { side, size, entryPrice, exitPrice, fee } = trade;
  const qty = Number(size) || 0;
  const entry = Number(entryPrice) || 0;
  const exit = Number(exitPrice) || 0;
  const feeNum = Number(fee) || 0;

  let pnl = 0;
  if (side === "long") {
    pnl = (exit - entry) * qty - feeNum;
  } else {
    pnl = (entry - exit) * qty - feeNum;
  }

  return pnl;
}

// Formatting
function formatCurrency(n) {
  const isNeg = n < 0;
  const abs = Math.abs(n);
  return (isNeg ? "-" : "") + "$" + abs.toFixed(2);
}

function formatDateForHeader(date) {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Main render function
function render(state) {
  const now = new Date();

  // Header date
  document.getElementById("currentDate").textContent = formatDateForHeader(now);

  // Inputs
  document.getElementById("initialBalance").value = state.initialBalance
    ? state.initialBalance
    : "";

  document.getElementById("dailyGoal").value = state.goals.daily || "";
  document.getElementById("weeklyGoal").value = state.goals.weekly || "";
  document.getElementById("monthlyGoal").value = state.goals.monthly || "";

  // Trade date default
  const tradeDateInput = document.getElementById("tradeDate");
  if (!tradeDateInput.value) {
    tradeDateInput.value = todayISO();
  }

  // Calculations
  let totalPnl = 0;
  let dailyPnl = 0;
  let weeklyPnl = 0;
  let monthlyPnl = 0;

  state.trades.forEach((t) => {
    const pnl = calculateTradePnl(t);
    totalPnl += pnl;
    if (isSameDay(t.date, now)) dailyPnl += pnl;
    if (isSameWeek(t.date, now)) weeklyPnl += pnl;
    if (isSameMonth(t.date, now)) monthlyPnl += pnl;
  });

  const currentBalance = Number(state.initialBalance || 0) + totalPnl;

  // Stats display
  document.getElementById("currentBalance").textContent =
    formatCurrency(currentBalance);
  document.getElementById("totalPnl").textContent = formatCurrency(totalPnl);
  document.getElementById("dailyPnl").textContent = formatCurrency(dailyPnl);

  // Goal progress
  function updateProgress(pnl, goal, barId, labelId) {
    const bar = document.getElementById(barId);
    const label = document.getElementById(labelId);
    if (!goal || goal <= 0) {
      bar.style.width = "0%";
      label.textContent = "No goal";
      return;
    }
    const raw = (pnl / goal) * 100;
    const pct = Math.max(0, Math.min(raw, 200)); // cap at 200%
    bar.style.width = pct + "%";
    label.textContent = `${Math.round(raw)}%`;
  }

  updateProgress(
    dailyPnl,
    state.goals.daily,
    "dailyProgress",
    "dailyProgressLabel"
  );
  updateProgress(
    weeklyPnl,
    state.goals.weekly,
    "weeklyProgress",
    "weeklyProgressLabel"
  );
  updateProgress(
    monthlyPnl,
    state.goals.monthly,
    "monthlyProgress",
    "monthlyProgressLabel"
  );

  // Trades table
  const tbody = document.getElementById("tradesTableBody");
  tbody.innerHTML = "";

  if (!state.trades.length) {
    document.getElementById("emptyTradesState").style.display = "block";
  } else {
    document.getElementById("emptyTradesState").style.display = "none";

    // Newest first
    const trades = [...state.trades].sort((a, b) => (a.date < b.date ? 1 : -1));

    trades.forEach((t, index) => {
      const tr = document.createElement("tr");

      const pnl = calculateTradePnl(t);
      const pnlClass = pnl >= 0 ? "pnl-positive" : "pnl-negative";

      tr.innerHTML = `
        <td>${t.date}</td>
        <td>${t.pair}</td>
        <td>${t.side === "long" ? "Long" : "Short"}</td>
        <td>${Number(t.size).toFixed(4)}</td>
        <td>${Number(t.entryPrice).toFixed(2)}</td>
        <td>${Number(t.exitPrice).toFixed(2)}</td>
        <td>${formatCurrency(Number(t.fee || 0))}</td>
        <td class="${pnlClass}">${formatCurrency(pnl)}</td>
        <td><button class="delete-btn" data-index="${index}" title="Delete trade">×</button></td>`;

      tbody.appendChild(tr);
    });
  }
}

// Event handlers

function setupHandlers(state) {
  const initialBalanceHelper = document.getElementById("initialBalanceHelper");
  const goalsHelper = document.getElementById("goalsHelper");
  const tradeHelper = document.getElementById("tradeHelper");

  document
    .getElementById("saveInitialBalance")
    .addEventListener("click", () => {
      const value = parseFloat(document.getElementById("initialBalance").value);
      if (isNaN(value) || value < 0) {
        initialBalanceHelper.textContent =
          "Please enter a valid non-negative number.";
        return;
      }
      state.initialBalance = value;
      saveState(state);
      initialBalanceHelper.textContent = "Saved initial balance.";
      render(state);
      setTimeout(() => (initialBalanceHelper.textContent = ""), 1500);
    });

  document.getElementById("saveGoals").addEventListener("click", () => {
    const daily = parseFloat(document.getElementById("dailyGoal").value) || 0;
    const weekly = parseFloat(document.getElementById("weeklyGoal").value) || 0;
    const monthly =
      parseFloat(document.getElementById("monthlyGoal").value) || 0;

    if (daily < 0 || weekly < 0 || monthly < 0) {
      goalsHelper.textContent = "Goals cannot be negative.";
      return;
    }

    state.goals = { daily, weekly, monthly };
    saveState(state);
    goalsHelper.textContent = "Goals updated.";
    render(state);
    setTimeout(() => (goalsHelper.textContent = ""), 1500);
  });

  document.getElementById("addTrade").addEventListener("click", () => {
    const date = document.getElementById("tradeDate").value || todayISO();
    const pair = document.getElementById("pair").value.trim() || "N/A";
    const side = document.getElementById("side").value;
    const size = parseFloat(document.getElementById("size").value);
    const entryPrice = parseFloat(document.getElementById("entryPrice").value);
    const exitPrice = parseFloat(document.getElementById("exitPrice").value);
    const fee = parseFloat(document.getElementById("fee").value) || 0;
    const notes = document.getElementById("notes").value.trim();

    if ([size, entryPrice, exitPrice].some((v) => isNaN(v))) {
      tradeHelper.textContent = "Size, entry, and exit must be valid numbers.";
      return;
    }

    const trade = {
      id: Date.now(),
      date,
      pair,
      side,
      size,
      entryPrice,
      exitPrice,
      fee,
      notes,
    };

    state.trades.push(trade);
    saveState(state);
    tradeHelper.textContent = "Trade added.";
    render(state);

    // Light reset
    document.getElementById("size").value = "";
    document.getElementById("entryPrice").value = "";
    document.getElementById("exitPrice").value = "";
    document.getElementById("fee").value = "";
    document.getElementById("notes").value = "";

    setTimeout(() => (tradeHelper.textContent = ""), 1500);
  });

  // Delete trade via event delegation
  document.getElementById("tradesTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest(".delete-btn");
    if (!btn) return;
    const idx = parseInt(btn.dataset.index, 10);
    if (isNaN(idx)) return;

    // Trades sorted when rendering; keep it simple: rebuild based on displayed order
    const tradesSorted = [...state.trades].sort((a, b) =>
      a.date < b.date ? 1 : -1
    );
    const tradeToDelete = tradesSorted[idx];

    state.trades = state.trades.filter((t) => t.id !== tradeToDelete.id);
    saveState(state);
    render(state);
  });
}

// Init
window.addEventListener("DOMContentLoaded", () => {
  const state = loadState();
  setupHandlers(state);
  render(state);
});
