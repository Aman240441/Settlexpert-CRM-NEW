import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { CheckCircle2 } from 'lucide-react';

interface ClientOnboardingMainViewProps {
  userRole?: string;
}

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  occupation: '',
  is_married: '',
  living_with: '',
  accommodation: '',
  spouse_phone: '',
  total_debt: '',
  num_lenders: '',
  monthly_income: '',
  salary_account_bank: '',
  salary_date: '',
  auto_debit_lenders: '',
  blank_cheque_lenders: '',
  spouse_monthly_income: '',
  parents_monthly_income: '',
  other_monthly_income: '',
  family_monthly_income: '',
  family_monthly_expenses: '',
  monthly_emi: '',
  emi_income_ratio: '',
  emi_management_earlier: '',
  loan_reasons: '',
  default_reasons: '',
  settlement_fund_source: '',
  onboarding_points_explained: '',
  agreed_truecaller: '',
  agreed_cctv: '',
  spouse_aware: '',
  parents_aware: '',
  early_drop_likelihood: '',
  onboarding_comments: '',
  onboarding_advocate_name: '',
  onboarding_advocate_email: '',
  preferred_third_location: '',
};

type FormState = typeof EMPTY_FORM;

const mapClientToForm = (c: any): FormState => {
  const out = { ...EMPTY_FORM };
  (Object.keys(EMPTY_FORM) as Array<keyof FormState>).forEach((k) => {
    const v = c?.[k];
    out[k] = v === null || v === undefined ? '' : String(v);
  });
  return out;
};

export const ClientOnboardingMainView: React.FC<ClientOnboardingMainViewProps> = ({ userRole }) => {
  const [clients, setClients] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [loadingClient, setLoadingClient] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const loadClients = async () => {
    try {
      const res = await api.getCRMClients();
      setClients(res.clients || []);
    } catch {
      // ignore initial list error
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const handleSelectClient = async (id: string) => {
    setSelectedId(id);
    setSuccess('');
    setError('');
    if (!id) {
      setForm(EMPTY_FORM);
      return;
    }
    setLoadingClient(true);
    try {
      const res = await api.getCRMClient(id);
      setForm(mapClientToForm(res.client));
    } catch (err: any) {
      setError(err.message || 'Failed to load client');
    } finally {
      setLoadingClient(false);
    }
  };

  const setField = (k: keyof FormState, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const n = (v: string) => (Number.isFinite(Number(v)) && v !== '' ? Number(v) : 0);
  const calcFamilyIncome = n(form.monthly_income) + n(form.spouse_monthly_income) + n(form.parents_monthly_income) + n(form.other_monthly_income);
  const calcEmiRatio = n(form.monthly_income) > 0 ? Number(((n(form.monthly_emi) / n(form.monthly_income)) * 100).toFixed(2)) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess('');
    setError('');
    try {
      let targetId = selectedId;
      if (!targetId) {
        const created = await api.createCRMClient({
          name: form.name,
          phone: form.phone,
          email: form.email,
          total_debt: form.total_debt,
        });
        targetId = created.id;
        setSelectedId(targetId);
      }
      const res = await api.updateCRMClient(targetId, form);
      setForm(mapClientToForm(res.client));
      setSuccess(`Onboarding saved (${res.client?.client_number || targetId})`);
      await loadClients();
    } catch (err: any) {
      setError(err.message || 'Failed to save onboarding');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="crm-card p-4 sm:p-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base font-bold text-[#1E293B]">Client Onboarding Call (36 Questions)</h3>
          <p className="text-xs text-[#64748B] mt-0.5">Role: {userRole || 'staff'}</p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => handleSelectClient(e.target.value)}
          className="px-3 py-2 text-xs crm-input min-w-[220px]"
        >
          <option value="">+ New Client Onboarding</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.client_number} — {c.name} ({c.phone})
            </option>
          ))}
        </select>
      </div>

      {success && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}
      {error && <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>}
      {loadingClient && <div className="mb-4 text-xs text-[#64748B]">Loading client onboarding data...</div>}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Field label="1. Client Name *">
          <input required value={form.name} onChange={(e) => setField('name', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="2. Client Email">
          <input type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="3. Client Phone Number *">
          <input required value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="4. Occupation">
          <input value={form.occupation} onChange={(e) => setField('occupation', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="5. Married?">
          <select value={form.is_married} onChange={(e) => setField('is_married', e.target.value)} className="w-full px-3 py-2 text-xs crm-input">
            <option value="">Not provided</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
        <Field label="6. Living with?">
          <input value={form.living_with} onChange={(e) => setField('living_with', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="7. Accommodation">
          <input value={form.accommodation} onChange={(e) => setField('accommodation', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="8. Spouse Phone Number">
          <input value={form.spouse_phone} onChange={(e) => setField('spouse_phone', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="9. Loan Amount (₹)">
          <input type="number" value={form.total_debt} onChange={(e) => setField('total_debt', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="10. Number of Lenders">
          <input type="number" value={form.num_lenders} onChange={(e) => setField('num_lenders', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="11. Client's Monthly Income (₹)">
          <input type="number" value={form.monthly_income} onChange={(e) => setField('monthly_income', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="12. Salary Account Bank">
          <input value={form.salary_account_bank} onChange={(e) => setField('salary_account_bank', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="13. Salary Date">
          <input value={form.salary_date} onChange={(e) => setField('salary_date', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="14. Auto-Debit Lenders (names)">
          <input type="text" value={form.auto_debit_lenders} onChange={(e) => setField('auto_debit_lenders', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="15. Blank Cheque Lenders (names)">
          <input type="text" value={form.blank_cheque_lenders} onChange={(e) => setField('blank_cheque_lenders', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="16. Spouse Monthly Income (₹)">
          <input type="number" value={form.spouse_monthly_income} onChange={(e) => setField('spouse_monthly_income', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="17. Parents Monthly Income (₹)">
          <input type="number" value={form.parents_monthly_income} onChange={(e) => setField('parents_monthly_income', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="18. Other Sources Income (₹)">
          <input type="number" value={form.other_monthly_income} onChange={(e) => setField('other_monthly_income', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="19. Family Monthly Income (Auto)">
          <input readOnly value={calcFamilyIncome || ''} placeholder="Auto-calculated" className="w-full px-3 py-2 text-xs crm-input bg-[#F8FAFC]" />
        </Field>
        <Field label="20. Family Monthly Expenses (₹)">
          <input type="number" value={form.family_monthly_expenses} onChange={(e) => setField('family_monthly_expenses', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="21. Monthly EMI Paid Earlier (₹)">
          <input type="number" value={form.monthly_emi} onChange={(e) => setField('monthly_emi', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="22. EMI to Income Ratio % (Auto)">
          <input readOnly value={calcEmiRatio ? `${calcEmiRatio}%` : ''} placeholder="Auto-calculated" className="w-full px-3 py-2 text-xs crm-input bg-[#F8FAFC]" />
        </Field>
        <Field label="23. How EMIs Managed Earlier">
          <input value={form.emi_management_earlier} onChange={(e) => setField('emi_management_earlier', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="24. Reasons for Taking Loan">
          <input value={form.loan_reasons} onChange={(e) => setField('loan_reasons', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="25. Reasons Unable to Pay Back">
          <input value={form.default_reasons} onChange={(e) => setField('default_reasons', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="26. Source of Settlement Funds">
          <input value={form.settlement_fund_source} onChange={(e) => setField('settlement_fund_source', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="27. Points Explained in Call">
          <input value={form.onboarding_points_explained} onChange={(e) => setField('onboarding_points_explained', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="28. Agreed to Truecaller Premium?">
          <select value={form.agreed_truecaller} onChange={(e) => setField('agreed_truecaller', e.target.value)} className="w-full px-3 py-2 text-xs crm-input">
            <option value="">Not provided</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
        <Field label="29. Agreed to Install CCTV at Home?">
          <select value={form.agreed_cctv} onChange={(e) => setField('agreed_cctv', e.target.value)} className="w-full px-3 py-2 text-xs crm-input">
            <option value="">Not provided</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
        <Field label="30. Spouse Aware of Proceedings?">
          <select value={form.spouse_aware} onChange={(e) => setField('spouse_aware', e.target.value)} className="w-full px-3 py-2 text-xs crm-input">
            <option value="">Not provided</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
        <Field label="31. Parents Aware of Proceedings?">
          <select value={form.parents_aware} onChange={(e) => setField('parents_aware', e.target.value)} className="w-full px-3 py-2 text-xs crm-input">
            <option value="">Not provided</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
        <Field label="32. Likelihood of Early Drop">
          <select value={form.early_drop_likelihood} onChange={(e) => setField('early_drop_likelihood', e.target.value)} className="w-full px-3 py-2 text-xs crm-input">
            <option value="">Not provided</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
        </Field>
        <Field label="33. Any Other Comments">
          <input value={form.onboarding_comments} onChange={(e) => setField('onboarding_comments', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="34. Advocate Name">
          <input value={form.onboarding_advocate_name} onChange={(e) => setField('onboarding_advocate_name', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="35. Advocate Email ID">
          <input type="email" value={form.onboarding_advocate_email} onChange={(e) => setField('onboarding_advocate_email', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>
        <Field label="36. Preferred Third Location">
          <input value={form.preferred_third_location} onChange={(e) => setField('preferred_third_location', e.target.value)} placeholder="Not provided" className="w-full px-3 py-2 text-xs crm-input" />
        </Field>

        <div className="sm:col-span-2 lg:col-span-3 flex justify-end pt-2">
          <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
            {saving ? 'Saving...' : selectedId ? 'Update Onboarding (36 Fields)' : 'Create & Save Onboarding'}
          </button>
        </div>
      </form>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <label className="block text-[11px] font-semibold text-[#475569] mb-1">{label}</label>
    {children}
  </div>
);
