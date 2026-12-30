import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Download } from 'lucide-react';

export const ReportsView: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getReportsSummary({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      });
      setSummary(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const exportCSV = () => {
    if (!summary) return;
    const rows: string[] = ['Section,Item,Metric1,Metric2'];
    (summary.leadsBySource || []).forEach((r: any) => rows.push(`Leads by Source,"${r.source}",${r.total},${r.converted}`));
    (summary.counsellorConversion || []).forEach((r: any) => rows.push(`Counsellor Conversion,"${r.counsellor}",${r.total_leads},${r.converted}`));
    (summary.lenderSettlements || []).forEach((r: any) => rows.push(`Lender Settlements,"${r.bank_name}",${r.total_cases},${r.settled_count}`));
    (summary.advocateTurnaround || []).forEach((r: any) => rows.push(`Advocate Turnaround,"${r.advocate}",${r.total_items},${r.replied_count}`));
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `settlexpert-report-${fromDate || 'all'}-${toDate || 'all'}.csv`;
    a.click();
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="crm-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-3 py-2 text-xs crm-input" />
          <span className="text-xs text-[#64748B]">to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-3 py-2 text-xs crm-input" />
          <button onClick={load} className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#2563EB] text-white cursor-pointer">Apply Filter</button>
        </div>
        <button onClick={exportCSV} disabled={!summary} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] cursor-pointer">
          <Download className="h-3.5 w-3.5 text-[#2563EB]" /> Export CSV
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>}
      {loading && <div className="p-6 text-xs text-[#64748B]">Loading reports...</div>}

      {!loading && summary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ReportTable title="Leads by Source" cols={['Source', 'Total', 'Converted']} rows={(summary.leadsBySource || []).map((r: any) => [r.source, r.total, r.converted])} />
          <ReportTable title="Counsellor Conversion" cols={['Counsellor', 'Total Leads', 'Converted']} rows={(summary.counsellorConversion || []).map((r: any) => [r.counsellor, r.total_leads, r.converted])} />
          <ReportTable title="Agreements vs Fees Paid" cols={['Total Agreements', 'Sent', 'Fees Paid Leads']} rows={[[summary.agreementsVsFees?.total_agreements || 0, summary.agreementsVsFees?.sent_count || 0, summary.agreementsVsFees?.fees_paid_count || 0]]} />
          <ReportTable title="Collections & Overdue / Grace" cols={['Verified Receipts', 'Collected (₹)', 'Grace (1-6d) / Overdue (>6d)']} rows={[[summary.collections?.count || 0, `₹${Number(summary.collections?.total_amount || 0).toLocaleString('en-IN')}`, `${summary.overdueAndGrace?.grace_count || 0} / ${summary.overdueAndGrace?.overdue_count || 0}`]]} />
          <ReportTable title="Lender-wise Settlements" cols={['Lender', 'Total Cases', 'Settled / NOC']} rows={(summary.lenderSettlements || []).map((r: any) => [r.bank_name, r.total_cases, r.settled_count])} />
          <ReportTable title="Advocate Notice Turnaround" cols={['Advocate', 'Total Queue', 'Reply Sent / Closed']} rows={(summary.advocateTurnaround || []).map((r: any) => [r.advocate, r.total_items, r.replied_count])} />
        </div>
      )}
    </div>
  );
};

const ReportTable: React.FC<{ title: string; cols: string[]; rows: any[][] }> = ({ title, cols, rows }) => (
  <div className="crm-card p-4 overflow-x-auto">
    <h3 className="text-xs font-bold uppercase text-[#64748B] mb-3">{title}</h3>
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-[#E2E8F0] text-[#64748B] text-left">
          {cols.map((c) => <th key={c} className="py-2 pr-3">{c}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-[#F1F5F9]">
        {rows.length === 0 ? (
          <tr><td colSpan={cols.length} className="py-4 text-center text-[#94A3B8]">No records</td></tr>
        ) : rows.map((r, i) => (
          <tr key={i}>
            {r.map((cell, j) => <td key={j} className="py-2 pr-3 font-medium text-[#1E293B]">{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
