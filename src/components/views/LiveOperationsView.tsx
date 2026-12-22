import React, { useCallback, useEffect, useState } from 'react';
import { backendRequest } from '../../firebase/backendClient';

type ModuleKey = 'appointments' | 'customers' | 'waitlist' | 'retention' | 'loyalty' | 'reviews' | 'automations' | 'settings';
type Row = Record<string, any>;
const modules: { id: ModuleKey; label: string; description: string }[] = [
  { id: 'appointments', label: 'Search Appointments', description: 'Bookings, calendar entries and appointment status' },
  { id: 'customers', label: 'Customers', description: 'Customer profiles, contact details and notes' },
  { id: 'waitlist', label: 'Waitlist', description: 'Customers waiting for an available slot' },
  { id: 'retention', label: 'Retention', description: 'Follow-up dates and customer retention tracking' },
  { id: 'loyalty', label: 'Loyalty', description: 'Customer points and membership tiers' },
  { id: 'reviews', label: 'Reviews & feedback', description: 'Customer ratings and feedback records' },
  { id: 'automations', label: 'Automation', description: 'Reminder and follow-up workflow configuration' },
  { id: 'settings', label: 'Business settings', description: 'Operational policies and configuration values' },
];
const today = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: string) => parts.find(part => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
};
const timeOptions = Array.from({ length: 96 }, (_, index) => {
  const hour = Math.floor(index / 4);
  const minute = String((index % 4) * 15).padStart(2, '0');
  const value = `${String(hour).padStart(2, '0')}:${minute}`;
  const label = new Date(2000, 0, 1, hour, Number(minute)).toLocaleTimeString('en-IN', {
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
  return { value, label };
});
const minutesFor = (value: string) => { const [h,m] = value.split(':').map(Number); return h*60+m; };
const appointmentActions: Record<string, string[]> = {
  booked: ['confirmed', 'cancelled', 'no-show'],
  confirmed: ['checked-in', 'cancelled', 'no-show'],
  'checked-in': ['in-progress', 'cancelled', 'no-show'],
  'in-progress': ['completed'],
  completed: [], cancelled: [], 'no-show': [],
};
const inputClass = 'w-full rounded-md border border-[#D8CEC4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8A747B]';
const labelClass = 'block text-xs font-medium text-[#5F5358]';

interface Props { businessId: string; role: string; onBack: () => void; }
export function LiveOperationsView({ businessId, role, onBack }: Props) {
  const [active, setActive] = useState<ModuleKey>('appointments');
  const [appointmentScreen, setAppointmentScreen] = useState<'list' | 'add'>('list');
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [analytics, setAnalytics] = useState<Row>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<Row>({});
  const [editingLoyaltyId, setEditingLoyaltyId] = useState('');
  const [pointsReason, setPointsReason] = useState('');
  const [historyOpenId, setHistoryOpenId] = useState('');
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [serviceMode, setServiceMode] = useState<'existing' | 'custom'>('existing');
  const [appointmentPeriod, setAppointmentPeriod] = useState<'all' | 'past' | 'today' | 'future'>('all');
  const [appointmentSearch, setAppointmentSearch] = useState('');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentService, setAppointmentService] = useState('');
  const [appointmentStaff, setAppointmentStaff] = useState('');
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleStatus, setModuleStatus] = useState('all');
  const canManage = role === 'owner' || role === 'manager';
  const canWriteAppointments = role === 'owner' || role === 'manager' || role === 'receptionist';
  const visibleModules = canManage ? modules : role === 'receptionist' ? modules.filter(item => ['appointments', 'customers', 'waitlist'].includes(item.id)) : modules.filter(item => item.id === 'appointments');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await backendRequest<{ ok: boolean; data: Record<string, Row[]>; analytics: Row }>(`getBusinessOperations?businessId=${encodeURIComponent(businessId)}`);
      if (!result.ok || !result.data) throw new Error('Operations service returned incomplete data.');
      setData(result.data); setAnalytics(result.analytics || {});
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load salon operations.'); }
    finally { setLoading(false); }
  }, [businessId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const defaults: Record<ModuleKey, Row> = {
      appointments: { date: today(), startTime: '10:00', endTime: '10:15', customerId: '', customerName: '', customerPhone: '', serviceId: '', serviceNameSnapshot: '', staffId: '', totalPriceInr: 0, status: 'booked' },
      customers: { name: '', phone: '', email: '', notes: '' },
      waitlist: { customerName: '', customerPhone: '', date: today(), status: 'waiting' },
      retention: { customerName: '', customerPhone: '', lastVisitDate: '', nextFollowUpDate: today(), status: 'follow-up-due', notes: '' },
      loyalty: { customerId: '', customerName: '', customerPhone: '', points: 0, tier: 'Member', status: 'active' },
      reviews: { customerName: '', rating: 5, feedback: '', status: 'new' },
      automations: { name: '', trigger: 'Appointment booked', channel: 'in-app', enabled: false },
      settings: { key: '', value: '' },
    };
    setForm(defaults[active]);
    setEditingLoyaltyId(''); setPointsReason('');
  }, [active]);
  const set = (key: string, value: unknown) => { setError(''); setForm((current: Row) => ({ ...current, [key]: value })); };
  const fields: Record<ModuleKey, { key: string; label: string; type?: string; options?: string[] }[]> = {
    appointments: [
      { key: 'date', label: 'Date', type: 'date' }, { key: 'startTime', label: 'Start time', type: 'time' }, { key: 'endTime', label: 'End time', type: 'time' },
      { key: 'customerName', label: 'Customer name' }, { key: 'customerPhone', label: 'Customer phone', type: 'tel' }, { key: 'serviceNameSnapshot', label: 'Service' },
      { key: 'staffId', label: 'Staff member', options: (data.staff || []).map((staff: Row) => String(staff.id)) }, { key: 'totalPriceInr', label: 'Price (₹)', type: 'number' }, { key: 'status', label: 'Status', options: ['booked', 'confirmed', 'checked-in', 'in-progress', 'completed', 'cancelled', 'no-show'] },
    ],
    customers: [{ key: 'name', label: 'Customer name' }, { key: 'phone', label: 'Mobile number', type: 'tel' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'notes', label: 'Notes' }],
    waitlist: [{ key: 'customerName', label: 'Customer name' }, { key: 'customerPhone', label: 'Phone', type: 'tel' }, { key: 'date', label: 'Preferred date', type: 'date' }, { key: 'status', label: 'Status', options: ['waiting', 'contacted', 'booked', 'removed'] }],
    retention: [{ key: 'customerName', label: 'Customer name' }, { key: 'customerPhone', label: 'Phone', type: 'tel' }, { key: 'lastVisitDate', label: 'Last visit', type: 'date' }, { key: 'nextFollowUpDate', label: 'Next follow-up', type: 'date' }, { key: 'status', label: 'Status', options: ['follow-up-due', 'contacted', 'rebooked', 'inactive'] }, { key: 'notes', label: 'Notes' }],
    loyalty: [{ key: 'customerName', label: 'Customer name' }, { key: 'customerPhone', label: 'Phone', type: 'tel' }, { key: 'points', label: 'Points', type: 'number' }, { key: 'tier', label: 'Membership tier', options: ['Member', 'Silver', 'Gold', 'Platinum'] }, { key: 'status', label: 'Membership status', options: ['active', 'inactive', 'suspended'] }],
    reviews: [{ key: 'customerName', label: 'Customer name' }, { key: 'rating', label: 'Rating', type: 'number' }, { key: 'feedback', label: 'Feedback' }, { key: 'status', label: 'Status', options: ['new', 'reviewed', 'published', 'archived'] }],
    automations: [{ key: 'name', label: 'Workflow name' }, { key: 'trigger', label: 'Trigger' }, { key: 'channel', label: 'Channel', options: ['in-app', 'email', 'sms', 'whatsapp'] }, { key: 'enabled', label: 'Enabled', options: ['true', 'false'] }],
    settings: [{ key: 'key', label: 'Setting key' }, { key: 'value', label: 'Setting value' }],
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const result = await backendRequest<{ ok: boolean }>('saveBusinessOperation', { method: 'POST', body: JSON.stringify({ businessId, module: active, record: active === 'loyalty' ? { ...form, ...(editingLoyaltyId ? { id: editingLoyaltyId } : {}), pointsReason } : form }) });
      if (!result.ok) throw new Error((result as any).message || 'Record was not saved.');
      setNotice(editingLoyaltyId && active === 'loyalty' ? 'Loyalty account updated successfully.' : 'Saved successfully.');
      if (active === 'loyalty') { setEditingLoyaltyId(''); setPointsReason(''); setForm({ customerId: '', customerName: '', customerPhone: '', points: 0, tier: 'Member', status: 'active' }); }
      if (active === 'appointments') { setForm({ date: today(), startTime: '10:00', endTime: '10:15', customerId: '', customerName: '', customerPhone: '', serviceId: '', serviceNameSnapshot: '', staffId: '', totalPriceInr: 0, status: 'booked' }); setCustomerMode('existing'); setServiceMode('existing'); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save record.'); }
    finally { setSaving(false); }
  };
  const rows = data[active] || [];
  const filteredRows = rows.filter((row: Row) => {
    const q = moduleSearch.trim().toLowerCase();
    const haystack = [row.name,row.phone,row.email,row.customerName,row.customerPhone,row.customerId,row.status,row.tier,row.points,row.notes,row.date,row.lastVisitDate,row.nextFollowUpDate].map(value => String(value ?? '')).join(' ').toLowerCase();
    const effectiveStatus = active === 'loyalty' ? String(row.status || 'active') : String(row.status || '');
    return (!q || haystack.includes(q)) && (moduleStatus === 'all' || effectiveStatus === moduleStatus);
  }).sort((a: Row,b: Row) => String(b.updatedAt?.seconds || b.createdAt?.seconds || '').localeCompare(String(a.updatedAt?.seconds || a.createdAt?.seconds || '')));
  const appointmentRows = (data.appointments || []).filter((row: Row) => {
    const d = String(row.date || ''); const q = appointmentSearch.trim().toLowerCase();
    const periodMatch = appointmentPeriod === 'all' || (appointmentPeriod === 'past' && d < today()) || (appointmentPeriod === 'today' && d === today()) || (appointmentPeriod === 'future' && d > today());
    const searchMatch = !q || [row.customerName, row.serviceNameSnapshot, row.staffNameSnapshot, row.staffId].some(v => String(v || '').toLowerCase().includes(q));
    return periodMatch && searchMatch && (!appointmentDate || d === appointmentDate) && (!appointmentService || String(row.serviceNameSnapshot || '') === appointmentService) && (!appointmentStaff || String(row.staffId || '') === appointmentStaff || String(row.staffNameSnapshot || '') === appointmentStaff);
  }).sort((a: Row, b: Row) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.startTime || '').localeCompare(String(b.startTime || '')));
  const editLoyalty = (row: Row) => { setEditingLoyaltyId(String(row.id)); setPointsReason(''); setForm({ ...row, points: Math.max(0, Number(row.points) || 0), tier: row.tier || 'Member', status: row.status || 'active' }); setNotice('Editing existing loyalty account. Save changes to update this record.'); setError(''); };
  const cancelLoyaltyEdit = () => { setEditingLoyaltyId(''); setPointsReason(''); setForm({ customerId: '', customerName: '', customerPhone: '', points: 0, tier: 'Member', status: 'active' }); setNotice(''); setError(''); };
  const updateAppointmentStatus = async (row: Row, status: string) => {
    setError(''); setNotice('');
    try {
      await backendRequest('saveBusinessOperation', { method: 'POST', body: JSON.stringify({ businessId, module: 'appointments', record: { id: row.id, status } }) });
      setNotice('Appointment status updated.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update appointment.'); }
  };
  const display = (row: Row) => {
    if (active === 'appointments') return [row.date, row.startTime, row.customerName, row.serviceNameSnapshot, row.staffNameSnapshot, row.status].filter(Boolean).join(' · ');
    if (active === 'customers') return [row.name, row.phone, row.email].filter(Boolean).join(' · ');
    if (active === 'waitlist') return [row.customerName, row.customerPhone, row.date, row.status].filter(Boolean).join(' · ');
    if (active === 'retention') return [row.customerName, row.customerPhone, row.lastVisitDate, row.nextFollowUpDate, row.status].filter(Boolean).join(' · ');
    if (active === 'loyalty') return [row.customerName, row.customerPhone, `${row.points || 0} points`, row.tier || 'Member', String(row.status || 'active').toUpperCase()].filter(Boolean).join(' · ');
    if (active === 'reviews') return [row.customerName, `${row.rating || 0}/5`, row.feedback, row.status].filter(Boolean).join(' · ');
    if (active === 'automations') return [row.name, row.trigger, row.channel, row.enabled ? 'Enabled' : 'Disabled', 'Delivery: not configured'].join(' · ');
    return [row.key, String(row.value ?? '')].join(' · ');
  };
  return <main className="min-h-screen bg-[#FAF8F5] text-[#261E21]">
    <header className="border-b border-[#E6DDD3] bg-white"><div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-8"><div><p className="font-editorial text-2xl font-semibold">BeautyParlour</p><p className="mt-1 text-xs text-[#7E7176]">LIVE SALON OPERATIONS</p></div><button onClick={onBack} className="rounded-md border border-[#D8CEC4] px-4 py-2 text-sm">Back to dashboard</button></div></header>
    <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-7 sm:px-8">
      <section><p className="text-xs uppercase tracking-widest text-[#8A747B]">Integrated workspace</p><h1 className="mt-2 font-editorial text-3xl font-semibold">Salon operations</h1><p className="mt-2 text-sm text-[#6E6266]">Live business records, scoped to the selected salon.</p></section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Appointments', analytics.appointments],['Today', analytics.todayAppointments],['Completed revenue', typeof analytics.completedRevenueInr === 'number' ? new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(analytics.completedRevenueInr) : '—'],['Customers', analytics.customers]].map(([label,value])=><div key={String(label)} className="rounded-lg border border-[#E6DDD3] bg-white p-4"><p className="text-xs text-[#6E6266]">{label}</p><p className="mt-2 text-2xl font-semibold">{value ?? '—'}</p></div>)}</section>
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav className="rounded-lg border border-[#E6DDD3] bg-white p-2">{canWriteAppointments && <button type="button" onClick={()=>{setActive('appointments');setAppointmentScreen('add');setNotice('');setError('');}} className={`mb-1 w-full rounded-md px-3 py-3 text-left text-sm ${active==='appointments'&&appointmentScreen==='add'?'bg-[#F0E9E1] font-semibold':'hover:bg-[#FAF8F5]'}`}><span className="block">+ Add Appointment</span><span className="mt-1 block text-xs font-normal text-[#7E7176]">Create a new booking</span></button>}{visibleModules.map(item=><button key={item.id} onClick={()=>{setActive(item.id);setModuleSearch('');setModuleStatus('all');if(item.id==='appointments')setAppointmentScreen('list');setNotice('');setError('');}} className={`mb-1 w-full rounded-md px-3 py-3 text-left text-sm ${active===item.id && (item.id!=='appointments'||appointmentScreen==='list')?'bg-[#F0E9E1] font-semibold':'hover:bg-[#FAF8F5]'}`}><span className="block">{item.label}</span><span className="mt-1 block text-xs font-normal text-[#7E7176]">{(data[item.id]||[]).length} records</span></button>)}</nav>
        <section className="space-y-5">
          <div className={`rounded-lg border border-[#E6DDD3] bg-white p-5 ${active==='appointments'&&appointmentScreen==='add'?'hidden':''}`}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{modules.find(x=>x.id===active)?.label}</h2></div><p className="mt-1 text-xs text-[#7E7176]">{modules.find(x=>x.id===active)?.description}</p>
            {active === 'appointments' && appointmentScreen==='list' && <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4"><label className={labelClass}>Period<select className={inputClass} value={appointmentPeriod} onChange={e=>setAppointmentPeriod(e.target.value as any)}><option value="all">All appointments</option><option value="past">Past appointments</option><option value="today">Today</option><option value="future">Future appointments</option></select></label><label className={labelClass}>Search customer / staff / service<input className={inputClass} placeholder="Type a name or service" value={appointmentSearch} onChange={e=>setAppointmentSearch(e.target.value)} /></label><label className={labelClass}>Exact date<input type="date" className={inputClass} value={appointmentDate} onChange={e=>setAppointmentDate(e.target.value)} /></label><label className={labelClass}>Service<select className={inputClass} value={appointmentService} onChange={e=>setAppointmentService(e.target.value)}><option value="">All services</option>{Array.from(new Set((data.appointments||[]).map((r:Row)=>String(r.serviceNameSnapshot||'')).filter(Boolean))).sort().map(v=><option key={v} value={v}>{v}</option>)}</select></label><label className={labelClass}>Staff member<select className={inputClass} value={appointmentStaff} onChange={e=>setAppointmentStaff(e.target.value)}><option value="">All staff</option>{(data.staff||[]).map((v:Row)=><option key={v.id} value={String(v.id)}>{v.name}</option>)}</select></label></div>}{['customers','waitlist','retention','loyalty'].includes(active) && <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className={labelClass}>Search records<input className={`${inputClass} mt-1`} placeholder="Name, mobile, status or notes" value={moduleSearch} onChange={e=>setModuleSearch(e.target.value)} /></label>{active!=='customers' && <label className={labelClass}>Filter by status<select className={`${inputClass} mt-1`} value={moduleStatus} onChange={e=>setModuleStatus(e.target.value)}><option value="all">All statuses</option>{(active==='waitlist'?['waiting','contacted','booked','removed']:active==='retention'?['follow-up-due','contacted','rebooked','inactive']:active==='loyalty'?['active','inactive','suspended']:[]).map(x=><option key={x} value={x}>{x}</option>)}</select></label>}</div>}{loading ? <p className="py-6 text-sm text-[#7E7176]">Loading live records…</p> : error && !notice ? <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{error}</p> : <div className="mt-4 divide-y divide-[#F0E9E1]">{(active==='appointments'?appointmentRows:filteredRows).length===0?<p className="py-5 text-sm text-[#7E7176]">No matching records. Adjust the filters or add a new record below.</p>:(active==='appointments'?appointmentRows:filteredRows).map(row=><div key={row.id} className="py-3"><p className="text-sm">{display(row)}</p>{active==='loyalty' && canManage && <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={()=>editLoyalty(row)} className="rounded border border-[#D8CEC4] px-3 py-1.5 text-xs font-medium hover:bg-[#FAF8F5]">Edit loyalty account</button><button type="button" onClick={()=>setHistoryOpenId(historyOpenId===String(row.id)?'':String(row.id))} className="rounded border border-[#D8CEC4] px-3 py-1.5 text-xs hover:bg-[#FAF8F5]">{historyOpenId===String(row.id)?'Hide points history':'Points history'}</button></div>}{active==='loyalty' && historyOpenId===String(row.id) && <div className="mt-3 rounded-md bg-[#FAF8F5] p-3"><p className="mb-2 text-xs font-semibold">Points history</p>{(row.pointsHistory||[]).length===0?<p className="text-xs text-[#7E7176]">No points changes recorded yet.</p>:(row.pointsHistory||[]).map((entry:Row)=><div key={entry.id} className="border-t border-[#E6DDD3] py-2 text-xs"><p>{Number(entry.previousBalance)||0} → {Number(entry.newBalance)||0} points ({Number(entry.change)>0?'+':''}{Number(entry.change)||0})</p><p className="mt-1 text-[#7E7176]">{entry.reason} · {entry.updatedAt?.seconds?new Date(entry.updatedAt.seconds*1000).toLocaleString('en-IN'):''}</p></div>)}</div>}{active==='appointments' && canWriteAppointments && <div className="mt-2 flex flex-wrap items-center gap-2">{(appointmentActions[String(row.status || 'booked')] || []).map(status=><button key={status} type="button" onClick={()=>void updateAppointmentStatus(row,status)} className="rounded border border-[#D8CEC4] px-2 py-1 text-[11px] capitalize hover:bg-[#FAF8F5]">{status}</button>)}{(appointmentActions[String(row.status || 'booked')] || []).length===0 && <span className="text-[11px] font-medium text-[#7E7176]">Status locked · {String(row.status || 'unknown')}</span>}</div>}<p className="mt-1 text-[11px] text-[#9A8C90]">Record ID: {row.id}</p></div>)}</div>}
          </div>
          {active === 'appointments' && !canWriteAppointments ? <p className="rounded-lg border border-[#E6DDD3] bg-white p-5 text-sm text-[#6E6266]">Your role has read-only access to appointments.</p> : <form onSubmit={save} className={`rounded-lg border border-[#E6DDD3] bg-white p-5 ${active==='appointments'&&appointmentScreen==='list'?'hidden':''}`}><h3 className="font-semibold">{active==='appointments'?'Appointment details':active==='loyalty'?(editingLoyaltyId?'Edit loyalty account':'Add loyalty account'):`Add ${modules.find(x=>x.id===active)?.label.toLowerCase()} record`}</h3>{active==='appointments' ? <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>Appointment date<input required type="date" min={today()} className={`${inputClass} mt-1`} value={String(form.date||today())} onChange={e=>set('date',e.target.value)} /></label>
              <label className={labelClass}>Start time<select required className={`${inputClass} mt-1`} value={String(form.startTime||'')} onChange={e=>{const start=e.target.value;const total=minutesFor(start)+15;const end=total<1440?String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0'):start;setForm(current=>({...current,startTime:start,endTime:end}));}}>{timeOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label className={labelClass}>End time<select required className={`${inputClass} mt-1`} value={String(form.endTime||'')} onChange={e=>set('endTime',e.target.value)}>{timeOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <div className="sm:col-span-2 rounded-md border border-[#E6DDD3] p-3">
                <div className="mb-2 flex items-center justify-between gap-3"><span className={labelClass}>Customer</span><div className="flex gap-2 text-xs"><button type="button" onClick={()=>{setCustomerMode('existing');set('customerId','');}} className={customerMode==='existing'?'font-semibold text-[#7A3B48]':'text-[#7E7176]'}>Existing customer</button><button type="button" onClick={()=>{setCustomerMode('new');set('customerId','');set('customerName','');set('customerPhone','');}} className={customerMode==='new'?'font-semibold text-[#7A3B48]':'text-[#7E7176]'}>+ New customer</button></div></div>
                {customerMode==='existing' ? <select required className={`${inputClass} mt-1`} value={String(form.customerId||'')} onChange={e=>{const c=(data.customers||[]).find((x:Row)=>x.id===e.target.value);setForm(current=>({...current,customerId:e.target.value,customerName:c?.name||'',customerPhone:c?.phone||''}));}}><option value="">Select customer (or add new)</option>{(data.customers||[]).map((c:Row)=><option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</select> : <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Customer name<input required className={`${inputClass} mt-1`} value={String(form.customerName||'')} onChange={e=>set('customerName',e.target.value)} /></label><label className={labelClass}>Customer phone<input required type="tel" className={`${inputClass} mt-1`} value={String(form.customerPhone||'')} onChange={e=>set('customerPhone',e.target.value)} /></label></div>}
                {customerMode==='existing' && form.customerId && <p className="mt-2 text-xs text-[#7E7176]">{form.customerName} · {form.customerPhone}</p>}
                {customerMode==='existing' && (data.customers||[]).length===0 && <p className="mt-2 text-xs text-[#7E7176]">No saved customers yet. Choose + New customer to enter details.</p>}
              </div>
              <div className="sm:col-span-2 rounded-md border border-[#E6DDD3] p-3">
                <div className="mb-2 flex items-center justify-between gap-3"><span className={labelClass}>Service</span><div className="flex gap-2 text-xs"><button type="button" onClick={()=>{setServiceMode('existing');set('serviceId','');}} className={serviceMode==='existing'?'font-semibold text-[#7A3B48]':'text-[#7E7176]'}>Service catalogue</button><button type="button" onClick={()=>{setServiceMode('custom');set('serviceId','');set('serviceNameSnapshot','');}} className={serviceMode==='custom'?'font-semibold text-[#7A3B48]':'text-[#7E7176]'}>+ Custom service</button></div></div>
                {serviceMode==='existing' ? <select required className={`${inputClass} mt-1`} value={String(form.serviceId||'')} onChange={e=>{const s=(data.services||[]).find((x:Row)=>x.id===e.target.value);setForm(current=>({...current,serviceId:e.target.value,serviceNameSnapshot:s?.name||'',totalPriceInr:s?.priceInr||0,endTime:timeOptions.find(t=>t.value===`${String(Math.floor((minutesFor(current.startTime||'10:00')+Number(s?.durationMin||60))/60)%24).padStart(2,'0')}:${String((minutesFor(current.startTime||'10:00')+Number(s?.durationMin||60))%60).padStart(2,'0')}`)?.value || current.endTime}));}}><option value="">Select a service (or custom)</option>{(data.services||[]).map((s:Row)=><option key={s.id} value={s.id}>{s.name} · ₹{s.priceInr} · {s.durationMin} min</option>)}</select> : <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Service name<input required className={`${inputClass} mt-1`} value={String(form.serviceNameSnapshot||'')} onChange={e=>set('serviceNameSnapshot',e.target.value)} /></label><label className={labelClass}>Price (₹)<input required type="number" min="0" className={`${inputClass} mt-1`} value={Number(form.totalPriceInr||0)} onChange={e=>set('totalPriceInr',Number(e.target.value))} /></label></div>}
                {serviceMode==='existing' && form.serviceId && <p className="mt-2 text-xs text-[#7E7176]">Price ₹{form.totalPriceInr} · duration updates end time automatically.</p>}
                {serviceMode==='existing' && (data.services||[]).length===0 && <p className="mt-2 text-xs text-[#7E7176]">No active services in the catalogue. Choose + Custom service to enter details.</p>}
              </div>
              <label className={labelClass}>Staff member<select required disabled={(data.staff||[]).length===0} className={`${inputClass} mt-1`} value={String(form.staffId||'')} onChange={e=>set('staffId',e.target.value)}><option value="">Select active staff member</option>{(data.staff||[]).map((s:Row)=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label className={labelClass}>Status<select className={`${inputClass} mt-1`} value={String(form.status||'booked')} onChange={e=>set('status',e.target.value)}>{['booked','confirmed','checked-in','in-progress','completed','cancelled','no-show'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
            </div> : <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {['waitlist','retention','loyalty'].includes(active) && <div className="sm:col-span-2"><label className={labelClass}>Link to customer profile<select className={`${inputClass} mt-1`} value={String(form.customerId||'')} onChange={e=>{const c=(data.customers||[]).find((x:Row)=>x.id===e.target.value);setForm(current=>({...current,customerId:e.target.value,customerName:c?.name||'',customerPhone:c?.phone||''}));}}><option value="">Select a customer</option>{(data.customers||[]).map((c:Row)=><option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</select><p className="mt-1 text-[11px] text-[#7E7176]">Choose a saved customer to keep their activity connected across modules.</p></label></div>}
              {fields[active].filter(field=>!(['waitlist','retention','loyalty'].includes(active) && ['customerName','customerPhone'].includes(field.key))).map(field=><label key={field.key} className={labelClass}>{field.label}{field.options?<select required={field.key==='staffId'} disabled={field.key==='staffId' && field.options.length===0} className={`${inputClass} mt-1 disabled:bg-[#F2EDE6] disabled:text-[#9A8C90]`} value={String(form[field.key] ?? field.options[0] ?? '')} onChange={e=>set(field.key,field.key==='enabled'?e.target.value==='true':e.target.value)}>{field.key==='staffId' && field.options.length===0 ? <option value="">No active staff members available</option> : field.options.map(option=><option key={option} value={option}>{field.key==='staffId' ? ((data.staff || []).find((staff: Row) => String(staff.id)===option)?.name || option) : option}</option>)}</select>:field.type==='time'?<select required className={`${inputClass} mt-1`} value={String(form[field.key] ?? '')} onChange={e=>set(field.key,e.target.value)}><option value="">Select time</option>{timeOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>:<input required={['date','customerName','customerPhone','serviceNameSnapshot','name','phone','key','value','trigger'].includes(field.key)} min={field.type==='date' ? today() : undefined} type={field.type||'text'} className={`${inputClass} mt-1`} value={String(form[field.key] ?? '')} onChange={e=>set(field.key,field.type==='number'?Number(e.target.value):e.target.value)} />}</label>)}</div>}
            {active==='appointments' && <p className="mt-3 text-xs text-[#7E7176]">{(data.staff || []).length===0 ? 'Add and activate a staff member in Staff Management before creating appointments.' : 'Choose an active staff member. The server checks staff activity and prevents overlapping bookings.'}</p>}
            {active==='loyalty' && <><label className={`${labelClass} sm:col-span-2`}>Reason for points change (required when changing points)<input className={`${inputClass} mt-1`} placeholder="e.g. Service reward, redemption or correction" value={pointsReason} onChange={e=>setPointsReason(e.target.value)} /></label><p className="mt-3 text-xs text-[#7E7176] sm:col-span-2">Membership tier is selected manually. Every points balance change is recorded in account history with its reason and staff member. Each customer can have only one loyalty account going forward.</p></>}{active==='automations' && <p className="mt-3 text-xs text-[#7E7176]">This saves workflow configuration only. SMS, WhatsApp and email delivery remain inactive until a provider is configured.</p>}
            
            {notice && <p className="mt-3 text-sm text-green-700">{notice}</p>}{error && <p className="mt-3 text-sm text-red-700">{error}</p>}
            {active==='loyalty' && editingLoyaltyId && <button type="button" onClick={cancelLoyaltyEdit} className="mt-5 mr-2 rounded-md border border-[#D8CEC4] px-5 py-2.5 text-sm">Cancel edit</button>}<button type="submit" disabled={saving || (active==='appointments' && (data.staff || []).length===0) || (!canManage && ['retention','loyalty','reviews','automations','settings'].includes(active))} className="mt-5 rounded-md bg-[#261E21] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">{saving?'Saving…':active==='loyalty'?(editingLoyaltyId?'Update loyalty account':'Create loyalty account'):'Save record'}</button>
          </form>}
        </section>
      </div>
    </div>
  </main>;
}
