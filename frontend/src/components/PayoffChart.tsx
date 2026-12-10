'use client';

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInr } from '@/lib/format';
import { PayoffPoint } from '@/types/optionlens';

interface PayoffChartProps {
  data: PayoffPoint[];
  spot: number;
  breakevens: number[];
}

export function PayoffChart({ data, spot, breakevens }: PayoffChartProps) {
  return (
    <div style={{ width: '100%', height: 380 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 16, right: 24, left: 16, bottom: 12 }}>
          <CartesianGrid stroke="#e7ede8" strokeDasharray="3 3" />
          <XAxis
            dataKey="spot"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => Math.round(v).toLocaleString('en-IN')}
            stroke="#738077"
            fontSize={12}
          />
          <YAxis
            tickFormatter={(v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`}
            stroke="#738077"
            fontSize={12}
            width={88}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#ffffff',
              border: '1px solid #dfe7e0',
              borderRadius: 7,
              color: '#243329',
              boxShadow: '0 4px 14px rgba(26, 48, 32, .08)',
              fontSize: '0.85rem',
            }}
            labelFormatter={(label) => `Underlying Spot: ${Number(label).toLocaleString('en-IN')}`}
            formatter={(value, name) => [
              formatInr(Number(value)),
              name === 'expiryPnl' ? 'Payoff at Expiry' : 'P&L Today (Black-Scholes)',
            ]}
          />
          <Legend
            formatter={(value) =>
              value === 'expiryPnl' ? 'Payoff at Expiry' : 'P&L Today (Black-Scholes)'
            }
          />
          <ReferenceLine y={0} stroke="#a8b4aa" strokeWidth={1} />
          <ReferenceLine
            x={spot}
            stroke="#b88335"
            strokeDasharray="4 4"
            label={{ value: `Spot ${spot}`, position: 'top', fill: '#946b2f', fontSize: 11 }}
          />
          {breakevens.map((be) => (
            <ReferenceLine
              key={be}
              x={be}
              stroke="#6b8b73"
              strokeDasharray="2 4"
              label={{ value: `BE ${be}`, position: 'insideTopRight', fill: '#456b4e', fontSize: 11 }}
            />
          ))}
          <Line
            type="linear"
            dataKey="expiryPnl"
            stroke="#28764e"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="todayPnl"
            stroke="#7b9a83"
            strokeWidth={2.2}
            strokeDasharray="6 3"
            dot={false}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
