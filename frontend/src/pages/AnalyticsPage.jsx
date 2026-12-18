import React from 'react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ChartColumn, Heart, Leaf, PackageX, TrendingDown } from 'lucide-react';
import { api } from '../api.js';
import { LoadingBlock, PageHeader, Panel } from '../components/UI.jsx';

const money = value => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(Number(value || 0));
const COLORS = ['#16A34A', '#F59E0B', '#14532D', '#65A30D', '#0F766E', '#F97316', '#38BDF8'];
function Metric({ icon: Icon, label, value, note, tone = 'green' }) {
  return <article className={`metric-card metric-${tone}`}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={17} /></span></div><strong>{value}</strong><small>{note}</small></article>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/api/dashboard/analytics').then(setData).catch(err => setError(err.message || 'Analytics could not be loaded.')); }, []);
  if (error) return <div className="inline-error"><AlertTriangle size={16} />{error}<button onClick={() => window.location.reload()}>Retry</button></div>;
  if (!data) return <LoadingBlock label="Calculating your recorded impact…" />;

  return <>
    <PageHeader eyebrow="MEASURE WHAT YOU RECORD" title="Waste insights" subtitle="A clear view of logged food use and waste—missing costs are never guessed." />
    <div className="metric-row analytics-metrics">
      <Metric icon={TrendingDown} label="Estimated financial loss" value={data.has_cost_data ? money(data.estimated_financial_loss) : '—'} note={data.has_cost_data ? 'From recorded waste costs' : 'No cost records yet'} tone="orange" />
      <Metric icon={Heart} label="Value consumed" value={data.has_cost_data ? money(data.estimated_value_consumed) : '—'} note="From recorded consumed quantities" />
      <Metric icon={PackageX} label="Expired quantity on hand" value={data.expired_quantity} note="Uses active inventory dates" tone="red" />
      <Metric icon={Leaf} label="Share of logged value consumed" value={data.recorded_consumption_share_pct == null ? '—' : `${data.recorded_consumption_share_pct}%`} note="Recorded consumed value ÷ consumed + waste value" />
    </div>
    <div className="analytics-note notice notice-neutral"><ChartColumn size={16} /><span>Quantities and value are computed from your recorded consumption and waste entries. Without a unit cost, financial loss remains unknown.</span></div>
    <div className="analytics-grid">
      <Panel title="Monthly recorded consumption and waste" subtitle="Seven recent months · recorded dollar value">
        <div className="chart-area chart-area-tall">
          {data.monthly.some(row => row.estimated_waste_value || row.recorded_consumed_value) ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.monthly} margin={{ top: 6, right: 8, left: -13, bottom: 0 }}><CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--line)" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} tickFormatter={v => `$${v}`} /><Tooltip formatter={value => money(value)} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 11 }} /><Legend wrapperStyle={{ fontSize: 10 }} /><Bar dataKey="estimated_waste_value" name="Recorded waste" fill="#F59E0B" radius={[5, 5, 0, 0]} /><Bar dataKey="recorded_consumed_value" name="Recorded consumption" fill="#16A34A" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="chart-empty"><span className="empty-icon"><ChartColumn size={19} /></span><strong>No cost history yet</strong><span>Add unit costs and log consumed/wasted quantities.</span></div>}
        </div>
      </Panel>
      <Panel title="Weekly recorded waste" subtitle="Last seven weeks · only logged quantities and costs">
        <div className="chart-area chart-area-tall">
          {data.has_waste_records ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.weekly_waste} margin={{ top: 8, right: 7, left: -13, bottom: 0 }}><CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--line)" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} tickFormatter={v => `$${v}`} /><Tooltip formatter={value => money(value)} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 11 }} /><Bar dataKey="estimated_loss" name="Recorded loss" fill="#F59E0B" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="chart-empty"><span className="empty-icon"><TrendingDown size={19} /></span><strong>No waste entries</strong><span>Record waste in an item detail page to track it.</span></div>}
        </div>
      </Panel>
      <Panel title="Most-wasted categories" subtitle="Ranked by recorded estimated dollar loss">
        <div className="chart-area chart-area-tall">
          {data.most_wasted_categories.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.most_wasted_categories} layout="vertical" margin={{ top: 7, right: 8, left: 4, bottom: 0 }}><CartesianGrid horizontal={false} strokeDasharray="3 4" stroke="var(--line)" /><XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} tickFormatter={v => `$${v}`} /><YAxis type="category" dataKey="category" axisLine={false} tickLine={false} width={86} tick={{ fill: 'var(--muted)', fontSize: 9 }} /><Tooltip formatter={value => money(value)} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 11 }} /><Bar dataKey="estimated_loss" name="Recorded loss" radius={[0, 6, 6, 0]}>{data.most_wasted_categories.map((row, i) => <Cell key={row.category} fill={COLORS[i % COLORS.length]} />)}</Bar></BarChart></ResponsiveContainer> : <div className="chart-empty"><span className="empty-icon"><PackageX size={19} /></span><strong>No category loss to rank</strong><span>Category cost records will appear after you log waste.</span></div>}
        </div>
      </Panel>
      <Panel title="Waste quantities by category and unit" subtitle={`${Number(data.expiring_soon_quantity).toFixed(3)} units are also approaching their recorded date.`}>
        <div className="chart-area chart-area-tall">
          {data.waste_quantity_by_category_and_unit.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.waste_quantity_by_category_and_unit} dataKey="quantity" nameKey="label" innerRadius="48%" outerRadius="77%" paddingAngle={3} stroke="none">{data.waste_quantity_by_category_and_unit.map((row, i) => <Cell key={row.label} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(value, name) => [`${value} units`, name]} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 10 }} /></PieChart></ResponsiveContainer> : <div className="chart-empty"><span className="empty-icon"><Leaf size={19} /></span><strong>No waste quantity logs</strong><span>Records appear here after food is logged as wasted.</span></div>}
        </div>
      </Panel>
    </div>
    <div className="safety-inline"><AlertTriangle size={16} /><span>Consumption shares reflect only costs and events recorded in FoodGuard; they are not a counterfactual waste-reduction measurement or a complete measure of household food waste.</span><a href="https://www.fsis.usda.gov/food-safety" target="_blank" rel="noreferrer">USDA FSIS</a></div>
  </>;
}
