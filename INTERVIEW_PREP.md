# OptionLens Interview Prep

Use these as practice answers, not lines to memorize. Explain the idea in your own words and be ready to point to the relevant code.

## Project overview

### 1. Tell me about OptionLens.

OptionLens is a full-stack options strategy analysis app. A user uploads an option-chain snapshot, builds a strategy with one to four call or put legs, and reviews its expiry payoff, breakevens, maximum profit and loss, and Greeks. It also shows a theoretical “today” P&L curve and can generate a beginner-friendly explanation. The app uses Next.js and TypeScript on the frontend, NestJS on the backend, PostgreSQL for accounts and saved strategies, and MongoDB for chain and analysis snapshots.

### 2. Walk me through the data flow.

The user signs in and receives a JWT. The frontend sends that token with authenticated API requests. For an upload, it sends the CSV plus spot, lot size, snapshot time, and interest rate. The API validates the rows, calculates an IV for each quote, then stores the chain in MongoDB. When the user builds and analyzes a strategy, the API resolves each leg against that saved chain and calls the pure pricing engine. It stores the strategy and legs in PostgreSQL and the computed analysis in MongoDB, then returns the result for the charts and tables.

### 3. Why use both PostgreSQL and MongoDB?

Users, strategies, and strategy legs have clear relationships, so PostgreSQL and TypeORM migrations fit them well. Uploaded chains and analysis results are snapshots with nested contract and curve data; MongoDB with Mongoose makes those documents straightforward to store and retrieve. Keeping the boundaries clear also makes it easier to query relational ownership while preserving a complete analysis snapshot.

## Pricing and options logic

### 4. How do you calculate time to expiry?

I parse the snapshot time as IST, including when the form gives a timezone-free local date and time. I parse expiry as 15:30 IST on the expiry date, subtract the timestamps, and divide calendar days by 365. If the snapshot is at or after expiry, the engine rejects it. This avoids the server timezone changing the answer when the app runs inside a UTC Docker container.

### 5. How does implied volatility get calculated?

The market gives us an option price, but IV is the volatility that makes Black–Scholes produce that price. There is no direct formula for IV, so the engine searches numerically. This implementation starts with a guess, uses Newton–Raphson when the step is safe, and falls back to bisection to keep the search within valid bounds. It stops when the price error is small or returns an unavailable status if the price is outside model bounds or it cannot converge.

### 6. Why mark IV unavailable instead of failing the whole strategy?

An uploaded price can be stale, invalid for the model, or below intrinsic value. In those cases a valid IV may not exist. Crashing would prevent the user from seeing any result. Instead, the leg is marked unavailable, its Greeks are omitted, and the result flags that some net Greeks are incomplete. That keeps the issue visible instead of pretending the number is reliable.

### 7. How do you calculate the Greeks for a multi-leg position?

Black–Scholes gives per-unit Greeks for each contract. I multiply each leg by its signed position size: BUY is positive, SELL is negative, and size is lots times lot size. Then I add the legs to get net Greeks. Theta is converted to a calendar-day amount and vega is stated per one implied-volatility point. If one leg has no IV, I flag the net result as incomplete.

### 8. How do you calculate payoff and breakevens at expiry?

At expiry, each option’s value is its intrinsic value: for a call, max(spot minus strike, zero); for a put, max(strike minus spot, zero). I compare that value with the entry premium and apply the side and contract quantity. The total payoff is a straight line between strike breakpoints, so the engine evaluates the breakpoints and line segments to find exact extrema and zero crossings. It can therefore find exact breakevens and detect when profit or loss is unbounded without relying on chart sampling.

### 9. What is the “today” curve?

It reprices each leg with Black–Scholes across a range of possible spot prices, using that leg’s saved IV and remaining time. It compares the theoretical value with the uploaded entry price, applies BUY/SELL and quantity, and sums the result. This is a model scenario, not a live quote or a forecast. The app also lets the user vary IV and days forward to see how assumptions change the curve.

### 10. What is volatility skew, and how does the project handle it?

Implied volatility often differs by strike, especially for index puts and calls. If I used one volatility for every strike, the model could misprice the wings of a spread and distort its Greeks. OptionLens solves IV separately for each uploaded option from its LTP and uses that leg’s IV in analysis. A limitation is that it does not yet fit a smooth, arbitrage-aware volatility surface; noisy or stale individual quotes can therefore make the per-leg IV noisy too.

## Backend, validation, and testing

### 11. What does the CSV upload validate?

It requires the expected headers and checks that the file has rows, that each snapshot uses one symbol and expiry, that expiry is a real `YYYY-MM-DD` date, that type is CE or PE, and that numeric fields are valid and non-negative. It rejects bid above ask and duplicate strike/type pairs. Validation errors include the CSV row number, so the user can correct the source file. A snapshot at or after 15:30 IST on expiry is rejected.

### 12. How is authentication handled?

The API hashes passwords with bcrypt and returns a signed JWT after login or signup. The frontend stores the token and sends it as a Bearer token. Nest’s AuthGuard verifies it and attaches the authenticated user to the request. Services scope reads and deletes to that user, so one account cannot access another account’s saved chains or strategies by changing an ID.

### 13. What tests did you write for the engine?

The Jest tests cover the exact expiry-time rule, put–call parity, IV recovery from prices generated at known volatility, unavailable IV cases, and hand-calculated spread results. The iron condor test checks maximum profit, maximum loss, and both breakevens. The short-straddle test verifies that maximum loss is displayed as Unlimited. I also have an integration-style engine test checking signed Greeks and the today curve at spot.

### 14. How would you investigate a 20% delta mismatch with a broker?

I would compare each leg at the same timestamp before comparing the total. Delta depends on spot, strike, time to expiry, rate, dividend or forward assumptions, and IV. I would also check whether both platforms use the same option side, signed quantity, lot size, IV source, and delta units—per unit, per lot, or for the full position. Once all inputs match, I would compare raw per-leg delta and add the signed, size-scaled values. The first differing leg or input tells me where to investigate next.

## Explain feature and Part B review

### 15. How do you keep “Explain this strategy” from inventing numbers or giving advice?

The engine calculates the figures and the prompt passes them to the provider as JSON. The system prompt tells the model to use only those numbers, respect BUY/SELL and signed Greek direction, explain worst-case risk, and avoid recommendations. The mock provider implements the same interface when no LLM key is configured. Prompt instructions reduce errors but do not guarantee compliance; a production version should validate returned numbers and fall back to a deterministic explanation if the response does not match the supplied analysis.

### 16. What was the most dangerous bug in the Part B code?

On the first fill, the code starts `avgPrice` at zero and then averages zero with the fill price. A BUY at ₹100 is recorded with an average price of ₹50. That makes unrealised P&L wrong immediately and can make a losing position look profitable. My regression test opens one lot at ₹100 and expects an average price of ₹100. The review also calls out wrong realised P&L when closing shorts, incorrect weighted averages, lot-size assumptions, and fee calculations.

### 17. How would you scale this if 2,000 users need updates every second?

I would price each contract once per quote update and cache its latest quote and Greeks by underlying, expiry, strike, and option type. Each user’s strategy still needs a signed aggregation because positions differ, but it can reuse the cached contract values. A market-data service can publish updates through a broker such as Redis Pub/Sub or a message queue, and WebSockets can push only relevant strategy updates to subscribed browsers. I would include timestamps, handle stale quotes, and measure throughput before deciding how many workers or partitions are needed.

## Limitations and follow-ups

### 18. What are the current limitations?

The app analyzes uploaded snapshots; it does not connect to a live exchange or broker feed. It assumes no dividends in Black–Scholes, uses the uploaded LTP as the IV-solving price, and does not include brokerage, taxes, slippage, or margin in strategy payoff. Per-contract IV is used rather than a fitted volatility surface. Those assumptions should be shown clearly, and the next improvements would be better quote selection, an IV surface, and explicit transaction-cost and margin estimates.

### 19. What would you change if you had more time?

I would first improve market-input quality: let users choose a consistent quote mark such as bid/ask midpoint, flag stale or crossed markets, and fit a smooth IV surface by expiry. Then I would add clearer handling for missing market data, transaction costs, and margin. For production scale, I would add a real-time feed, shared cache, and WebSocket updates, plus monitoring for stale prices and calculation latency. I would prioritize these by risk to the user and verify each with focused tests.

### 20. Did Docker Compose run successfully on your machine?

The images built successfully and Compose created the service containers, but the local Docker CLI then returned a permission error when it tried to connect to the Docker engine. I would describe that accurately: the Compose configuration and image builds were checked, but I did not claim a successful end-to-end runtime until the engine permissions are fixed and the web and API health checks pass.

## Quick practice tips

- Keep each answer to 30–60 seconds, then let the interviewer ask for detail.
- Explain signs and units out loud: BUY positive, SELL negative, and quantity equals lots times lot size.
- If you do not know an answer, say what input or assumption you would check first.
- Be ready to open the code and explain one test and one payoff calculation by hand.
- Do not describe sample CSV quotes as live market data or the “today” curve as a forecast.
