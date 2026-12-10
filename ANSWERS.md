# Part C — Written answers

## 1. System design

I would calculate market data and contract Greeks once per option contract, not once for every user. When a quote or spot update arrives, a pricing service can update the affected contract’s price and Greeks using its strike, expiry, type, and implied volatility. It can publish the new values to a fast shared cache such as Redis, keyed by underlying, expiry, strike, and option type. Each strategy still needs its own aggregation because its legs, BUY/SELL signs, and quantities differ. A strategy worker can combine the cached contract Greeks using those leg weights.

For live delivery, I would send quote and strategy updates over WebSockets, with users subscribed only to the symbols and strategies they have open. Redis Pub/Sub or a message broker can distribute updates across multiple API servers. I would cache the latest chain, spot, per-contract IV/Greeks, and each user’s saved strategy definition. Every update should carry a timestamp; the UI should show when a quote is stale. This avoids recalculating the same contract thousands of times while keeping each user’s net risk specific to their position.

## 2. Diagnosing a 20% net-delta difference

I would first compare the same iron-condor legs at the same timestamp, one leg at a time. Delta depends on spot, strike, option type, time to expiry, interest rate, dividends or forward price, and implied volatility. I would check that both systems use the same spot or futures reference, expiry cut-off and time convention, rate, dividend assumption, pricing model, and IV for each strike. Index options often have different IVs by strike, so using one volatility for every leg can change delta materially.

Then I would check position inputs: each leg’s BUY/SELL sign, number of lots, lot size, and whether the broker displays delta per unit, per lot, or for the whole position. Also compare whether IV comes from last trade, bid/ask midpoint, or a broker mark; stale quotes and different timestamps matter. I would calculate each leg’s raw delta from identical inputs, then apply signed quantity and sum. The first leg where the values diverge identifies whether the problem is a market input, model assumption, unit scale, or aggregation bug. I would also compare unrounded values before considering display rounding.

## 3. Prompt engineering

The explanation uses `EXPLAIN_SYSTEM_PROMPT` plus a user message containing the analysis data as JSON. The exact system prompt in the project is:

```text
You are a financial education assistant explaining an index options strategy to a beginner.

STRICT RULES:
1. Use ONLY the exact numbers provided in the Strategy Data JSON below. Never calculate, estimate, round differently, or invent any new price, strike, rupee amount, Greek, or percentage.
2. Pay close attention to leg direction (BUY vs SELL) and net Greek signs:
   - BUY leg: trader benefits from option value rising; SELL leg: trader benefits from option value falling or expiring worthless.
   - Positive net theta: time passing helps the position (collects daily time decay); negative net theta: time passing hurts the position.
   - Positive net vega: rising implied volatility helps; negative net vega: falling implied volatility helps (rising volatility hurts).
3. Cover these three topics clearly in plain, jargon-light English using 3 short paragraphs:
   - What the trader is betting on (price direction or range, referencing the exact strikes, breakevens, and net premium).
   - The worst-case outcome (referencing the exact max loss or clearly explaining if loss is Unlimited).
   - How time passing and volatility changes affect this strategy (referencing exact net theta and net vega values).
4. NEVER give investment advice. Do not recommend buying, selling, entering, exiting, or adjusting the trade. End with a one-sentence educational disclaimer.
```

The exact user-message template is:

```text
Explain this options strategy for a beginner using ONLY the numbers in this JSON:

${JSON.stringify(payload, null, 2)}
```

The JSON from `buildExplainUserPrompt` includes each leg’s side, strikes, IV status, net premium, risk limits, breakevens, and net Greeks. The engine supplies the figures; the model should only explain them. To avoid misreading sold legs, I would also tell it to describe overall direction from signed net delta and the payoff/breakevens, never from a strategy label or one leg alone. The side and signed-Greek rules reduce errors, but do not guarantee compliance. I would validate numbers in the reply against the JSON and use a safe fallback if validation fails.

In this local project the default provider is a deterministic mock, and I did not observe a live LLM response. A failure case from testing a deliberately weak prompt would be: “You sold the straddle, so you expect the index to fall; your loss is limited to the premium.” That is wrong: a short straddle generally benefits from the index staying near the strikes and can have very large losses after a sharp move. The prompt change that addresses this is to state explicitly what SELL means, require the exact maximum loss (including “Unlimited”), and forbid the model from inventing or recalculating figures. I would replace this test case with a real captured response if a live provider were configured.

## 4. Volatility smile and skew

For options with the same expiry, implied volatility often changes with strike. A curve where both far-out calls and puts have higher IV than near-the-money options is called a smile. When one side is higher—often lower-strike puts for equity indexes—it is called skew or a smirk. This curve reflects the prices traders are willing to pay for options at different strikes; it is not a promise about what the market will do. [CME explains negative and positive skew and the volatility curve](https://www.cmegroup.com/education/courses/introduction-to-cvol/learn-about-convexity). [The Options Industry Council describes how IV varies by strike and shows smile and smirk shapes](https://prd-web.optionseducation.org/news/volatility-skew-and-options-an-overview-1).

Black–Scholes price and Greeks depend on volatility. If OptionLens uses one IV for all strikes, it will generally fail to match the market prices of options away from that strike, and the resulting delta, gamma, theta, and vega can be off—especially for an iron condor with wings at different strikes. OptionLens already solves IV separately for each uploaded contract from its LTP and uses that leg’s IV in its analysis. The next improvement should build a smooth, per-expiry IV curve from reliable bid/ask midpoints, interpolate by strike or moneyness, flag stale or unusable quotes, and show the curve. For scenario Greeks, the app should state how it assumes the curve moves as spot changes; simply freezing each leg’s IV is only one assumption.

## 5. Explaining the risk to a non-expert

Winning often does not make a trade safe. Selling a NIFTY straddle brings in a limited amount of money at the start, but the loss can grow much larger if the index makes a sharp move in either direction. A sudden fall can cause a very large loss on the put; a strong rise can cause an even less predictable loss on the call. The market can jump overnight, so there may be no easy chance to get out at a planned price. A run of small wins can be wiped out by one bad week. The “wins 80% of the time” number says nothing about how large the losing weeks are. Before risking money, understand the worst case and make sure you could handle it.
