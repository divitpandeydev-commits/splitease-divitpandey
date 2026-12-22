import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatINR } from "../balances.js";

// Dashboard charts, lazy-loaded so Recharts is not in the first bundle.
export default function Charts({ byCategory, paidByMember, byMonth }) {
  return (
    <section className="chart-grid">
      <div className="card">
        <h2>Spending by category</h2>
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>
              {byCategory.map((c) => (
                <Cell key={c.name} fill={c.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatINR(v)} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="card">
        <h2>Paid by member</h2>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={paidByMember}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip formatter={(v) => formatINR(v)} />
            <Bar dataKey="paid" fill="#6366f1" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="card">
        <h2>Monthly trend</h2>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={byMonth}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis />
            <Tooltip formatter={(v) => formatINR(v)} />
            <Area type="monotone" dataKey="total" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.25} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
