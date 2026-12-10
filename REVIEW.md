# Part B — Review of the AI-written fills code

## What the code is trying to do

The code reads broker fills and groups them by option symbol. It tries to keep the open quantity, average entry price, and profit already booked when a trade is closed. It then marks open positions using the latest traded price (LTP), estimates charges, and returns realised P&L, unrealised P&L, charges, and the net total.

The overall plan makes sense, but several calculations can make the screen show a profit where there is a loss, or make the risk look much smaller than it is.

## Problems, ranked by risk

Line numbers below refer to the code in the assignment.

### 1. The first fill gets half its actual price — line 21

When a symbol is new, `avgPrice` starts at zero. The code then averages zero with the fill price. For example, buying one lot at ₹100 stores an average price of ₹50. If the option is marked at ₹110, the screen reports twice the real open profit.

**What the trader sees:** unrealised P&L can be badly overstated from the moment the position is opened. This is the most dangerous issue because it affects ordinary first trades and can make a losing position look profitable.

### 2. Adding to a position uses the wrong average — line 21

`(old average + fill price) / 2` gives the old and new prices equal weight, regardless of how many contracts were already held or how large the new fill is. The average cost must be weighted by the quantities. Adding one lot and adding ten lots should not have the same effect on the average.

**What the trader sees:** the displayed average entry price drifts away from the actual average cost, so unrealised P&L is wrong even after the first fill is fixed.

### 3. Closing a short position uses the long-position P&L formula — line 26

The code always calculates `(exit price - average entry price) × quantity`. That works for closing a long, but a short makes money when it is bought back for less than it was sold for. For a short, the sign must be reversed. For example, sell at ₹100 and buy back at ₹80: the gain is ₹20 per unit, but this code records a loss.

**What the trader sees:** realised gains on short options appear as losses, and losing short trades can appear as gains.

### 4. Reversing through zero keeps the old position’s cost basis — lines 26–27

If a fill is larger than the open position, part of it closes the old position and the remainder opens a position in the opposite direction. The code updates the quantity but never sets the new position’s average price to the reversal fill price. The new position inherits the old side’s basis.

**What the trader sees:** both realised P&L on the closing part and unrealised P&L on the new position can be wrong after a reversal.

### 5. It assumes every option lot contains 75 units — line 10 and line 16

The lot size is hard-coded for every symbol and expiry. Lot sizes can vary by underlying and can change over time, so the code needs the correct contract lot size for each fill (or the broker’s actual unit quantity).

**What the trader sees:** quantities and rupee P&L are scaled incorrectly for contracts whose lot size is not 75.

### 6. Charge turnover omits the lot size — line 42

`f.price * f.lots` calculates premium for the number of lots but not for the units in each lot. If `price` is a per-unit premium, turnover should include the contract’s unit quantity. The resulting STT estimate is too small by roughly the lot-size factor.

**What the trader sees:** charges look too low and net P&L looks better than it is.

### 7. STT is applied to every fill without considering its side — line 44

The code charges the same premium-turnover levy for BUY and SELL fills. A charge model should encode the actual rule and calculation basis for each charge separately. If this rate represents a sell-side levy, charging it on buys overstates charges; if it represents another fee, its rule should be named and documented.

**What the trader sees:** charges can be overstated or understated depending on the intended fee rules.

### 8. Brokerage is charged per fill, though the constant says per order — line 43

One broker order can be split into multiple fills. Charging ₹20 for every fill overstates brokerage when one order executes in pieces. The input has a fill ID but no order ID, so the code cannot reliably group fills into orders.

**What the trader sees:** brokerage changes with how the broker splits executions, even when the trader placed the same number of orders.

### 9. It assumes the account started the day flat — lines 13–14 and 33–34

`buildPositions` starts with an empty map and only sees the fills passed in. For a day P&L report, open positions carried from the previous day and their cost basis must also be included. Otherwise, an option held overnight is missing from the position and its current mark-to-market P&L is not counted.

**What the trader sees:** the report can omit overnight risk and show an incomplete unrealised P&L.

### 10. A missing LTP silently turns unrealised P&L into `NaN` — line 39

If `ltp` has no entry for a symbol, `ltp[p.symbol]` is `undefined`. The calculation then becomes `NaN`, and the total may also become `NaN` without explaining which quote is missing.

**What the trader sees:** blank, invalid, or unusable totals instead of a clear “missing market price” message.

### 11. Rounding each output separately can make the totals disagree — lines 46–52

The code rounds realised P&L, unrealised P&L, charges, and the total independently. With fractional rupee amounts, the displayed total may not equal the displayed realised plus unrealised P&L minus displayed charges. Keeping full precision for calculations and rounding only for display avoids this reconciliation problem.

**What the trader sees:** the figures on screen may not add up, which makes it harder to trust or reconcile the report.

## Why the first issue is the most dangerous

The first-fill error corrupts the cost basis for every new symbol. It does not require an unusual reversal or a special fee case. One ordinary BUY at ₹100 is stored as ₹50, so a later mark at ₹90 looks like a ₹40 loss per unit instead of the real ₹10 loss per unit. With a short first fill, the same bad basis can also make a losing trade look like a winner. That can directly mislead a trader about the position they currently hold.

## Regression test for the first-fill error

This test should fail against the supplied implementation because it stores ₹50 as the average price instead of ₹100.

```ts
describe('buildPositions', () => {
  it('keeps the full fill price as the average for a first position', () => {
    const fills: Fill[] = [
      {
        id: 'fill-1',
        symbol: 'NIFTY 29DEC 24800 CE',
        side: 'BUY',
        lots: 1,
        price: 100,
        time: '2026-12-01T09:20:15+05:30',
      },
    ];

    const position = buildPositions(fills).get(fills[0].symbol);

    expect(position?.qty).toBe(75);
    expect(position?.avgPrice).toBe(100);
  });
});
```

## AI use

AI was used to help inspect the position, P&L, and charge calculations and to draft this explanation. It helped surface the main issues, but I cannot claim it found every possible edge case. I checked the key cases by tracing the arithmetic with simple long and short fills. The examples and regression test make the most dangerous issue directly verifiable; I would still review the final implementation with the broker’s fee rules and real fill samples before relying on it.
