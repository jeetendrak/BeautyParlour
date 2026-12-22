import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { backendRequest } from '../../firebase/backendClient';
import type { StaffBreak, StaffLeave, StaffMember } from '../../types/domain';

type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
interface StaffOption extends StaffMember {}
interface Props { businessId: string; role: string; appointments: Array<Record<string, any>>; onBack: () => void; }
interface StaffResponse { ok: boolean; staff: StaffMember[] }
interface SaveResponse { ok: boolean; staff: StaffMember }
const DAYS: Array<{ id: Day; label: string }> = [
  { id: 'mon', label: 'Mon' }, { id: 'tue', label: 'Tue' }, { id: 'wed', label: 'Wed' },
  { id: 'thu', label: 'Thu' }, { id: 'fri', label: 'Fri' }, { id: 'sat', label: 'Sat' }, { id: 'sun', label: 'Sun' },
];
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const emptyForm = () => ({ name: '', title: 'Stylist', phone: '', email: '', skillsText: '', workingDays: ['tue','wed','thu','fri','sat','sun'] as Day[], shiftStart: '10:00', shiftEnd: '19:30', active: true });
const field = 'w-full rounded-md border border-[#D8CEC4] bg-white px-3 py-2.5 text-sm text-[#261E21] outline-none focus:border-[#7A3B48]';
const moneyDate = (value: string) => value ? new Date(value + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export function LiveStaffView({ businessId, role, appointments, onBack }: Props) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [leaveFor, setLeaveFor] = useState<StaffMember | null>(null);
  const [leaveDate, setLeaveDate] = useState(todayIST());
  const [leaveReason, setLeaveReason] = useState('');
  const canManage = role === 'owner' || role === 'manager';

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await backendRequest<StaffResponse>(`getBusinessStaff?businessId=${encodeURIComponent(businessId)}`);
      if (!result.ok || !Array.isArray(result.staff)) throw new Error('The staff service returned an invalid response.');
      setStaff(result.staff);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load staff.'); }
    finally { setLoading(false); }
  }, [businessId]);
  useEffect(() => { void load(); }, [load]);

  const utilization = useMemo(() => {
    const today = todayIST();
    const map: Record<string, { minutes: number; count: number }> = {};
    for (const item of appointments) {
      if (item.date !== today || item.status === 'cancelled' || item.status === 'no_show' || !item.staffId) continue;
      const current = map[item.staffId] || { minutes: 0, count: 0 };
      current.minutes += Number(item.totalDurationMin) || 0; current.count += 1; map[item.staffId] = current;
    }
    return map;
  }, [appointments]);

  const openAdd = () => { setEditing(null); setForm(emptyForm()); setFormOpen(true); };
  const openEdit = (item: StaffMember) => {
    setEditing(item);
    setForm({ name: item.name, title: item.title, phone: item.phone, email: item.email, skillsText: (item.skills || []).join(', '), workingDays: item.workingDays || [], shiftStart: item.shiftStart || '10:00', shiftEnd: item.shiftEnd || '19:30', active: item.active });
    setFormOpen(true);
  };
  const update = <K extends keyof ReturnType<typeof emptyForm>>(key: K, value: ReturnType<typeof emptyForm>[K]) => setForm(current => ({ ...current, [key]: value }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    const payload = {
      ...(editing ? { id: editing.id } : {}), businessId, name: form.name.trim(), title: form.title.trim() || 'Stylist',
      phone: form.phone.trim(), email: form.email.trim(), skills: form.skillsText.split(',').map(x => x.trim()).filter(Boolean),
      workingDays: form.workingDays, shiftStart: form.shiftStart, shiftEnd: form.shiftEnd,
      breaks: editing?.breaks || [], leaves: editing?.leaves || [], active: form.active,
    };
    try {
      const result = await backendRequest<SaveResponse>('saveBusinessStaff', { method: 'POST', body: JSON.stringify(payload) });
      if (!result.ok || !result.staff) throw new Error('Staff member could not be saved.');
      setStaff(current => editing ? current.map(item => item.id === result.staff.id ? result.staff : item) : [result.staff, ...current]);
      setFormOpen(false); setNotice(editing ? 'Staff profile updated successfully.' : 'Staff member added successfully.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save staff member.'); }
    finally { setSaving(false); }
  };

  const saveLeave = async (event: React.FormEvent) => {
    event.preventDefault(); if (!leaveFor || !leaveReason.trim()) return;
    setSaving(true); setError('');
    const updated = { ...leaveFor, leaves: [...(leaveFor.leaves || []), { id: crypto.randomUUID(), date: leaveDate, reason: leaveReason.trim(), status: 'pending' as const }] };
    try {
      const result = await backendRequest<SaveResponse>('saveBusinessStaff', { method: 'POST', body: JSON.stringify({ ...updated, businessId }) });
      setStaff(current => current.map(item => item.id === updated.id ? result.staff : item));
      setLeaveFor(null); setLeaveReason(''); setNotice('Leave request recorded.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to record leave.'); }
    finally { setSaving(false); }
  };

  const approveLeave = async (item: StaffMember, leaveId: string) => {
    const updated = { ...item, leaves: (item.leaves || []).map(leave => leave.id === leaveId ? { ...leave, status: 'approved' as const } : leave) };
    setSaving(true); setError('');
    try {
      const result = await backendRequest<SaveResponse>('saveBusinessStaff', { method: 'POST', body: JSON.stringify({ ...updated, businessId }) });
      setStaff(current => current.map(row => row.id === item.id ? result.staff : row)); setNotice('Leave approved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to approve leave.'); }
    finally { setSaving(false); }
  };

  const toggleActive = async (item: StaffMember) => {
    setSaving(true); setError('');
    try {
      const result = await backendRequest<SaveResponse>('saveBusinessStaff', { method: 'POST', body: JSON.stringify({ ...item, businessId, active: !item.active }) });
      setStaff(current => current.map(row => row.id === item.id ? result.staff : row));
      setNotice(result.staff.active ? 'Staff member activated.' : 'Staff member paused.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update staff status.'); }
    finally { setSaving(false); }
  };

  return <main className="min-h-screen bg-[#FAF8F5] text-[#1F191C]">
    <header className="sticky top-0 z-20 border-b border-[#E6DDD3] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <div><p className="font-editorial text-2xl font-semibold">BeautyParlour</p><p className="mt-1 text-xs text-[#7E7176]">LIVE SALON WORKSPACE</p></div>
        <button type="button" onClick={onBack} className="rounded-md border border-[#D8CEC4] px-4 py-2 text-sm hover:bg-[#FAF8F5]">← Dashboard</button>
      </div>
    </header>
    <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-7 sm:px-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-medium uppercase tracking-widest text-[#8A747B]">People · Live data</p><h1 className="mt-2 font-editorial text-3xl font-semibold">Staff &amp; Utilization</h1><p className="mt-2 text-sm text-[#6E6266]">Manage staff profiles, skills, shifts, availability and leave.</p></div>
        {canManage && <button type="button" onClick={openAdd} className="rounded-md bg-[#261E21] px-5 py-3 text-sm font-medium text-white hover:bg-[#49343B]">+ Add staff</button>}
      </section>
      {error && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</div>}
      {notice && <div className="rounded-lg border border-[#D8E7DC] bg-[#F3F8F4] p-4 text-sm text-[#2C5E49]">{notice}</div>}
      {loading ? <div className="rounded-lg border border-[#E6DDD3] bg-white p-8 text-sm text-[#7E7176]">Loading staff records…</div> :
        staff.length === 0 ? <div className="rounded-lg border border-[#E6DDD3] bg-white p-10 text-center"><h2 className="font-editorial text-xl">No staff members yet</h2><p className="mt-2 text-sm text-[#7E7176]">Add your first team member to start managing shifts and availability.</p></div> :
        <div className="grid gap-4 md:grid-cols-2">
          {staff.map(item => {
            const u = utilization[item.id] || { minutes: 0, count: 0 }; const pct = Math.min(100, Math.round(u.minutes / 480 * 100));
            return <article key={item.id} className="space-y-4 rounded-lg border border-[#E6DDD3] bg-white p-5">
              <div className="flex items-start gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F2EDE6] text-sm font-semibold text-[#7A3B48]">{item.initials || item.name.slice(0,2).toUpperCase()}</div>
                <div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">{item.name}</h2><p className="text-xs text-[#7E7176]">{item.title}</p><p className="mt-1 text-xs text-[#7E7176]">{item.phone || 'No phone'} · {item.email || 'No email'}</p></div>
                <span className={`rounded-full px-2.5 py-1 text-xs ${item.active ? 'bg-[#EDF5EF] text-[#2C5E49]' : 'bg-[#F4ECEC] text-[#8A3D48]'}`}>{item.active ? 'Active' : 'Paused'}</span>
              </div>
              <div><div className="mb-1 flex justify-between text-xs text-[#6E6266]"><span>Today's booked time</span><span>{u.count} appts · {u.minutes} min</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[#F2EDE6]"><div className="h-full rounded-full bg-[#7A3B48]" style={{ width: `${pct}%` }} /></div></div>
              <div className="space-y-1 text-xs text-[#5F5358]"><p><b className="text-[#1F191C]">Skills:</b> {(item.skills || []).join(' · ') || 'General salon'}</p><p><b className="text-[#1F191C]">Working days:</b> {(item.workingDays || []).map(day => day.toUpperCase()).join(', ') || 'Not set'}</p><p><b className="text-[#1F191C]">Shift:</b> {item.shiftStart || '—'} – {item.shiftEnd || '—'}</p><p><b className="text-[#1F191C]">Breaks:</b> {(item.breaks || []).length ? item.breaks.map(b => `${b.label} (${b.start}–${b.end})`).join(' · ') : 'None configured'}</p></div>
              <div className="border-t border-[#E6DDD3] pt-3"><div className="flex items-center justify-between"><span className="text-xs font-medium text-[#5F5358]">Leave records</span>{canManage && <button type="button" onClick={() => { setLeaveFor(item); setLeaveDate(todayIST()); }} className="text-xs font-medium text-[#7A3B48]">+ Log leave</button>}</div>
                {(item.leaves || []).length ? <ul className="mt-2 space-y-2">{item.leaves.map(leave => <li key={leave.id} className="flex items-center justify-between gap-3 text-xs"><span><b>{moneyDate(leave.date)}</b> · {leave.reason}</span>{leave.status === 'pending' && canManage ? <button type="button" disabled={saving} onClick={() => void approveLeave(item, leave.id)} className="font-medium text-[#2C5E49]">Approve</button> : <span className={leave.status === 'approved' ? 'text-[#2C5E49]' : 'text-[#8A5312]'}>{leave.status}</span>}</li>)}</ul> : <p className="mt-2 text-xs text-[#7E7176]">No leave entries.</p>}
              </div>
              {canManage && <div className="flex flex-wrap justify-end gap-2 border-t border-[#E6DDD3] pt-3"><button type="button" disabled={saving} onClick={() => openEdit(item)} className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs">Edit profile</button><button type="button" disabled={saving} onClick={() => void toggleActive(item)} className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs">{item.active ? 'Pause staff' : 'Activate staff'}</button></div>}
            </article>;
          })}
        </div>}
    </div>

    {formOpen && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4"><form onSubmit={save} className="my-6 w-full max-w-2xl space-y-4 rounded-xl bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between"><h2 className="font-editorial text-2xl font-semibold">{editing ? 'Edit staff profile' : 'Add staff member'}</h2><button type="button" onClick={() => setFormOpen(false)} className="text-xl text-[#7E7176]">×</button></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-[#5F5358]">Full name<input required value={form.name} onChange={e => update('name',e.target.value)} className={field+' mt-1'} /></label><label className="text-xs font-medium text-[#5F5358]">Role / job title<input value={form.title} onChange={e => update('title',e.target.value)} placeholder="Senior Stylist" className={field+' mt-1'} /></label><label className="text-xs font-medium text-[#5F5358]">Mobile number<input value={form.phone} onChange={e => update('phone',e.target.value)} className={field+' mt-1'} /></label><label className="text-xs font-medium text-[#5F5358]">Email address<input type="email" value={form.email} onChange={e => update('email',e.target.value)} className={field+' mt-1'} /></label></div>
      <label className="block text-xs font-medium text-[#5F5358]">Skills (comma separated)<input value={form.skillsText} onChange={e => update('skillsText',e.target.value)} placeholder="Haircut, Colour, Spa" className={field+' mt-1'} /></label>
      <div><p className="mb-2 text-xs font-medium text-[#5F5358]">Working days</p><div className="flex flex-wrap gap-2">{DAYS.map(day => <label key={day.id} className={`cursor-pointer rounded-md border px-3 py-2 text-xs ${form.workingDays.includes(day.id) ? 'border-[#7A3B48] bg-[#F7EEF0] text-[#7A3B48]' : 'border-[#D8CEC4] text-[#6E6266]'}`}><input type="checkbox" className="sr-only" checked={form.workingDays.includes(day.id)} onChange={e => update('workingDays',e.target.checked ? [...form.workingDays,day.id] : form.workingDays.filter(x => x !== day.id))} />{day.label}</label>)}</div></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-[#5F5358]">Shift start<input required type="time" value={form.shiftStart} onChange={e => update('shiftStart',e.target.value)} className={field+' mt-1'} /></label><label className="text-xs font-medium text-[#5F5358]">Shift end<input required type="time" value={form.shiftEnd} onChange={e => update('shiftEnd',e.target.value)} className={field+' mt-1'} /></label></div>
      <label className="flex items-center gap-2 text-sm text-[#5F5358]"><input type="checkbox" checked={form.active} onChange={e => update('active',e.target.checked)} />Staff member active</label>
      <div className="flex justify-end gap-2 border-t border-[#E6DDD3] pt-4"><button type="button" onClick={() => setFormOpen(false)} className="rounded-md border border-[#D8CEC4] px-4 py-2 text-sm">Cancel</button><button disabled={saving} type="submit" className="rounded-md bg-[#261E21] px-5 py-2 text-sm text-white">{saving ? 'Saving…' : 'Save staff'}</button></div>
    </form></div>}

    {leaveFor && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><form onSubmit={saveLeave} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl"><h2 className="font-editorial text-xl font-semibold">Log leave · {leaveFor.name}</h2><label className="block text-xs font-medium text-[#5F5358]">Leave date<input required type="date" value={leaveDate} onChange={e => setLeaveDate(e.target.value)} className={field+' mt-1'} /></label><label className="block text-xs font-medium text-[#5F5358]">Reason<input required value={leaveReason} onChange={e => setLeaveReason(e.target.value)} placeholder="e.g. Personal leave" className={field+' mt-1'} /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setLeaveFor(null)} className="rounded-md border border-[#D8CEC4] px-4 py-2 text-sm">Cancel</button><button disabled={saving} type="submit" className="rounded-md bg-[#261E21] px-4 py-2 text-sm text-white">Save leave</button></div></form></div>}
  </main>;
}
