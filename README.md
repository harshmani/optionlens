# OptionLens

OptionLens is a full-stack TypeScript index options strategy analyzer. Users can sign up or log in, upload an option chain CSV snapshot, compose a 1–4 leg options strategy (or start from presets like Long Straddle, Bull Call Spread, and Iron Condor), inspect exact expiry payoffs alongside a Black–Scholes "today" P&L curve and scaled Greeks, adjust live IV-shift and days-forward scenario sliders, and generate a plain-English beginner explanation.

---

## Quick Start (Docker Compose)

> **Zero manual database steps required.** `docker compose up --build` starts PostgreSQL, MongoDB, runs TypeORM migrations automatically on API startup, seeds the demo user and sample NIFTY option chain, and launches both the NestJS API and Next.js frontend.

1. Copy the root environment template (optional — defaults work out of the box for local Docker):
   ```bash
   cp .env.example .env
   ```
2. Start all four services (`web`, `api`, `postgres`, `mongo`):
   ```bash
   docker compose up --build
   ```
   On Windows PowerShell, the optional launcher starts Docker Desktop if needed, waits for its engine, then starts the same Compose services and prints their status and recent logs:
   ```powershell
   .\run-optionlens.ps1
   ```
3. Open the web app at **http://localhost:3001** (API runs at **http://localhost:3000**).
4. Click **"Try Demo Account (`demo@optionlens.in`)"** (password: `Demo@1234`), or create your own account and upload [`sample_option_chain.csv`](./sample_option_chain.csv) using:
   - **Spot Price:** `24800`
   - **Lot Size:** `75`
   - **Risk-free Rate (%):** `6.5`
   - **Snapshot Time (IST):** `2026-12-08T10:00`

---

## Running Tests, Linting & Builds

From the repository root (or inside `backend/` / `frontend/`):

```bash
# Run pure engine Jest unit tests (one command)
npm test

# Lint both backend and frontend
npm run lint

# Build both backend and frontend
npm run build
```

### Local Development (without Docker)

Requires Node.js 20+, PostgreSQL and MongoDB installed and running locally, and databases configured to match `backend/.env.example` (PostgreSQL database/user/password: `optionlens`; MongoDB database: `optionlens`). The backend template uses `localhost` for both services and keeps LLM explanations on the mock provider, so no API key is needed for local phase 1 development.

```bash
# Backend (run in its own terminal)
cp backend/.env.example backend/.env
npm --prefix backend run start:dev

# Frontend (run in a second terminal)
cp frontend/.env.example frontend/.env.local
npm --prefix frontend run dev
```

Open **http://localhost:3001**. If dependencies are not installed yet, run `npm --prefix backend install` and `npm --prefix frontend install` once before starting the services. PostgreSQL and MongoDB must be started separately; this workflow does not use Docker.

---

## Architecture Notes

### Monorepo Layout

- `backend/src/engine/` — **Pure TypeScript pricing & payoff engine** with zero database or HTTP dependencies:
  - `time.ts`: IST (`+05:30`) parsing and calendar-day time-to-expiry (`calendarDays / 365`).
  - `black-scholes.ts`: European Black–Scholes price (no dividends) and per-unit Greeks.
  - `iv-solver.ts`: Safeguarded Newton–Raphson + bisection fallback IV solver from LTP. Returns `{ status: 'UNAVAILABLE', reason }` instead of throwing if LTP is below intrinsic/lower bound or fails to converge.
  - `payoff.ts`: Exact piecewise-linear expiry metrics (max profit, max loss, `"Unlimited"` detection, exact breakevens) plus theoretical P&L today curve across spot prices.
- `backend/src/auth/` — Email/password authentication with `bcrypt` hashing (`12` rounds), JWT bearer tokens, and `AuthGuard`.
- `backend/src/common/filters/http-exception.filter.ts` — Global NestJS exception filter normalizing validation, HTTP, and runtime errors.
- `backend/src/chains/` — CSV upload validation (`bid <= ask`, non-negative prices/OI, no duplicate `strike + type`, single symbol & expiry per snapshot, snapshot strictly before `15:30 IST` expiry) and persistence in **MongoDB** (`option_chain_snapshots`).
- `backend/src/strategies/` — Relational strategy & leg persistence in **PostgreSQL** via TypeORM (`users`, `strategies`, `strategy_legs` with explicit migration `InitialSchema1700000000000`), plus computed result snapshots stored in **MongoDB** (`analysis_snapshots`).
- `backend/src/explain/` — `ExplainService` interface with `MockExplainProvider` and `LlmExplainProvider` (OpenAI-compatible or Gemini), switched via `LLM_PROVIDER` and `LLM_API_KEY`. The prompt lives in `backend/src/explain/explain.prompt.ts`.
- `frontend/` — **Next.js 15 (App Router)** strict TypeScript UI with Recharts dual-curve payoff visualization, interactive IV-shift & days-forward sliders, and row-level CSV error reporting.

### Decimals, Rounding & Time Zones

- **Floating-point precision inside the engine:** All Black–Scholes, Newton–Raphson IV solving, and piecewise-linear breakeven calculations run in IEEE-754 double precision (`number`) with `1e-7` convergence tolerances so put–call parity and exact root interpolation remain accurate.
- **Display & storage rounding:** Monetary amounts (`netPremium`, `maxProfit`, `maxLoss`, `expiryPnl`, `todayPnl`) and breakeven prices are rounded to **2 decimal places** (`round2`) at output boundaries. Implied volatility (%) and scaled Greeks are rounded to **4 decimal places** (`roundTo(x, 4)`). PostgreSQL stores `strike` and `ltp` as `NUMERIC(12,2)` with a TypeORM numeric transformer so numbers are never deserialized as strings.
- **Time zones (IST):** Indian index options expire at **15:30:00 IST (`+05:30`)** on the expiry date. Bare `datetime-local` snapshot inputs (`YYYY-MM-DDTHH:mm`) are explicitly interpreted in `+05:30` regardless of the server's OS timezone (`UTC` inside Docker containers). Time to expiry `T` is `(expiryMs - snapshotMs) / 86_400_000 / 365`.

---

## How the Engine Works (Bull Call Spread Worked Example)

Consider a 1-lot **NIFTY Bull Call Spread** (`lotSize = 75`) using prices from a snapshot:

- **Leg 1 (Long Call):** `BUY` 1 lot of `24800 CE` @ **₹180**
- **Leg 2 (Short Call):** `SELL` 1 lot of `25000 CE` @ **₹80**

1. **Net Premium:**
   - Paid on bought `24800 CE`: `-180 × 1 × 75 = -₹13,500`
   - Received on sold `25000 CE`: `+80 × 1 × 75 = +₹6,000`
   - **Net Premium:** `-100 × 75 = -₹7,500` (a net debit of ₹7,500)

2. **Piecewise-Linear Payoff at Expiry ($S_T$):**
   - Sorted unique breakpoints: `[0, 24800, 25000]`
   - For $S_T \le 24800$: both calls expire worthless $\rightarrow \text{P\&L} = -₹7,500$
   - For $S_T = 25000$: `24800 CE` intrinsic $= 200$, `25000 CE` intrinsic $= 0 \rightarrow (200 - 100) \times 75 = +₹7,500$
   - Slope above $25000$: $(+1 - 1) \times 75 = 0$ (payoff is flat above `25000`)

3. **Max Profit & Max Loss:**
   - **Max Loss:** **-₹7,500** (the net debit paid, occurring at any $S_T \le 24800$)
   - **Max Profit:** **₹7,500** (strike width $200 - 100$ net debit $= 100 \times 75$, occurring at any $S_T \ge 25000$)

4. **Exact Breakeven:**
   - Between `24800` ($\text{P\&L} = -7500$) and `25000` ($\text{P\&L} = +7500$), linear interpolation solves:
     $$x = 24800 + (25000 - 24800) \times \frac{7500}{7500 - (-7500)} = 24800 + 200 \times 0.5 = \mathbf{24900}$$
   - **Breakeven:** **24900** (long call strike `24800` + net debit `100` per unit).

---

## Known Limitations

- **Single-expiry snapshots:** Each uploaded CSV represents one underlying symbol and one expiry date; calendar spreads across different expiries require extending the upload validator.
- **Flat IV per contract & no dividends:** Black–Scholes assumes zero dividend yield and uses each contract's solved IV from LTP; transaction charges (STT, brokerage, GST), bid/ask slippage, and margin requirements are not deducted from P&L.
- **Demo environment:** Docker Desktop was not installed on the build host, so `docker compose up` configuration was written against standard PostgreSQL 16, MongoDB 7, and Node 22 Alpine images; verify live containers on a Docker-enabled host or cloud platform.
