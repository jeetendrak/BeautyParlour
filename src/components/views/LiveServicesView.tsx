import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { backendRequest } from '../../firebase/backendClient';
import type { ServiceAddOn, ServiceItem } from '../../types/domain';

const CATEGORIES: Array<'All' | ServiceItem['category']> = [
  'All', 'Hair', 'Skin', 'Nails', 'Bridal', 'Spa', 'Grooming',
];

interface StaffOption { id: string; name: string; active?: boolean }
interface Props {
  businessId: string;
  role: string;
  staff: StaffOption[];
  onBack: () => void;
}
interface ServicesResponse { ok: boolean; services: ServiceItem[] }
interface SaveResponse { ok: boolean; service: ServiceItem }

const money = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(value || 0);

const emptyForm = () => ({
  name: '', category: 'Hair' as ServiceItem['category'], description: '',
  durationMin: '60', priceInr: '1500', rebookIntervalDays: '45',
  eligibleStaffIds: [] as string[], addOns: [] as ServiceAddOn[], active: true,
});

export function LiveServicesView({ businessId, role, staff, onBack }: Props) {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [filter, setFilter] = useState<'All' | ServiceItem['category']>('All');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const canManage = role === 'owner' || role === 'manager';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await backendRequest<ServicesResponse>(
        `getBusinessServices?businessId=${encodeURIComponent(businessId)}`,
      );
      if (!result.ok || !Array.isArray(result.services)) {
        throw new Error('The services API returned an invalid response.');
      }
      setServices(result.services);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load services.');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const visibleServices = useMemo(() => services
    .filter(item => filter === 'All' || item.category === filter)
    .sort((a, b) => a.name.localeCompare(b.name)), [services, filter]);

  const openEditor = (service?: ServiceItem) => {
    setEditing(service || null);
    setEditorOpen(true);
    setForm(service ? {
      name: service.name,
      category: service.category,
      description: service.description || '',
      durationMin: String(service.durationMin),
      priceInr: String(service.priceInr),
      rebookIntervalDays: String(service.rebookIntervalDays || 45),
      eligibleStaffIds: service.eligibleStaffIds || [],
      addOns: service.addOns || [],
      active: service.active,
    } : emptyForm());
    setNotice('');
    setError('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    const durationMin = Number(form.durationMin);
    const priceInr = Number(form.priceInr);
    const rebookIntervalDays = Number(form.rebookIntervalDays);
    if (!form.name.trim() || !Number.isFinite(durationMin) || durationMin < 1 ||
        !Number.isFinite(priceInr) || priceInr < 0 ||
        !Number.isFinite(rebookIntervalDays) || rebookIntervalDays < 1) {
      setError('Enter a service name, valid duration, price and rebooking interval.');
      return;
    }
    if (form.addOns.some(item => !item.name.trim() || item.durationMin < 1 || item.priceInr < 0)) {
      setError('Complete each add-on name, duration and price, or remove the incomplete row.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result = await backendRequest<SaveResponse>('saveBusinessService', {
        method: 'POST',
        body: JSON.stringify({
          businessId, ...(editing ? { id: editing.id } : {}),
          ...form, name: form.name.trim(), description: form.description.trim(),
          durationMin, priceInr, rebookIntervalDays,
          addOns: form.addOns.map(item => ({ ...item, name: item.name.trim() })),
        }),
      });
      if (!result.ok || !result.service) throw new Error('The service could not be saved.');
      setServices(current => [
        ...current.filter(item => item.id !== result.service.id),
        result.service,
      ]);
      setEditing(null);
      setEditorOpen(false);
      setForm(emptyForm());
      setNotice(editing ? 'Service updated successfully.' : 'Service created successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save service.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (service: ServiceItem) => {
    if (!canManage) return;
    setSaving(true);
    setError('');
    try {
      const result = await backendRequest<SaveResponse>('saveBusinessService', {
        method: 'POST',
        body: JSON.stringify({
          ...service, businessId, active: !service.active,
        }),
      });
      if (!result.ok || !result.service) throw new Error('Unable to update service status.');
      setServices(current => current.map(item => item.id === service.id ? result.service : item));
      setNotice(service.active ? 'Service paused.' : 'Service activated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update service.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass = 'w-full rounded-md border border-[#D8CEC4] bg-white px-3 py-2 text-sm text-[#261E21] outline-none focus:border-[#8A747B]';
  const update = <K extends keyof ReturnType<typeof emptyForm>>(key: K, value: ReturnType<typeof emptyForm>[K]) =>
    setForm(current => ({ ...current, [key]: value }));

  return (
    <main className="min-h-screen bg-[#FAF8F5] text-[#1F191C]">
      <header className="border-b border-[#E6DDD3] bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div>
            <p className="font-editorial text-2xl font-semibold">BeautyParlour</p>
            <p className="mt-1 text-xs text-[#7E7176]">LIVE SALON WORKSPACE · SERVICES</p>
          </div>
          <button type="button" onClick={onBack} className="rounded-md border border-[#D8CEC4] px-4 py-2 text-sm hover:bg-[#FAF8F5]">
            Back to dashboard
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-[1200px] space-y-6 px-5 py-8 sm:px-8">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-[#8A747B]">Service catalogue</p>
            <h1 className="mt-2 font-editorial text-3xl font-semibold">Services &amp; Add-ons</h1>
            <p className="mt-2 text-sm text-[#6E6266]">Manage categories, INR pricing, duration, staff eligibility and optional add-ons.</p>
          </div>
          {canManage && <button type="button" onClick={() => openEditor()} className="rounded-md bg-[#7A3B48] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#65303C]">+ Add service</button>}
        </section>

        {notice && <p className="rounded-md border border-[#D8E6D9] bg-[#F3F8F2] px-4 py-3 text-sm text-[#315B3B]">{notice}</p>}
        {error && <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}

        {editorOpen ? (
          <form onSubmit={save} className="rounded-lg border border-[#E6DDD3] bg-white p-5 sm:p-7">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{editing ? 'Edit service' : 'Add service'}</h2>
              <button type="button" onClick={() => { setEditing(null); setEditorOpen(false); setForm(emptyForm()); }} className="text-sm text-[#7A3B48]">Close</button>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-xs font-medium text-[#5F5358] sm:col-span-2">Service name
                <input required maxLength={120} value={form.name} onChange={e => update('name', e.target.value)} className={`${fieldClass} mt-1`} />
              </label>
              <label className="text-xs font-medium text-[#5F5358]">Category
                <select value={form.category} onChange={e => update('category', e.target.value as ServiceItem['category'])} className={`${fieldClass} mt-1`}>
                  {CATEGORIES.filter(item => item !== 'All').map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-[#5F5358] sm:col-span-3">Description
                <textarea rows={2} maxLength={1000} value={form.description} onChange={e => update('description', e.target.value)} className={`${fieldClass} mt-1`} />
              </label>
              <label className="text-xs font-medium text-[#5F5358]">Service duration (minutes)
                <input required type="number" min="1" max="1440" value={form.durationMin} onChange={e => update('durationMin', e.target.value)} className={`${fieldClass} mt-1`} />
              </label>
              <label className="text-xs font-medium text-[#5F5358]">Service price (₹)
                <input required type="number" min="0" value={form.priceInr} onChange={e => update('priceInr', e.target.value)} className={`${fieldClass} mt-1`} />
              </label>
              <label className="text-xs font-medium text-[#5F5358]">Rebooking interval (days)
                <input required type="number" min="1" value={form.rebookIntervalDays} onChange={e => update('rebookIntervalDays', e.target.value)} className={`${fieldClass} mt-1`} />
                <span className="mt-1 block text-[11px] font-normal leading-relaxed text-[#7E7176]">Suggested number of days before the customer is due for this service again.</span>
              </label>
            </div>

            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-[#5F5358]">Eligible staff</p>
              <div className="flex flex-wrap gap-2">
                {staff.map(person => <label key={person.id} className="flex items-center gap-2 rounded-md border border-[#E6DDD3] px-3 py-2 text-xs">
                  <input type="checkbox" checked={form.eligibleStaffIds.includes(person.id)} onChange={e => update('eligibleStaffIds', e.target.checked ? [...form.eligibleStaffIds, person.id] : form.eligibleStaffIds.filter(id => id !== person.id))} className="accent-[#7A3B48]" />
                  {person.name}
                </label>)}
                {staff.length === 0 && <p className="text-xs text-[#7E7176]">No staff records are available yet.</p>}
              </div>
            </div>

            <div className="mt-5 border-t border-[#E6DDD3] pt-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-medium text-[#5F5358]">Optional add-ons</p>
                <button type="button" onClick={() => update('addOns', [...form.addOns, { id: `addon-${Date.now()}-${form.addOns.length}`, name: '', durationMin: 15, priceInr: 500, active: true }])} className="text-xs font-medium text-[#7A3B48]">+ Add row</button>
              </div>
              <div className="space-y-3">
                {form.addOns.map((item, index) => <div key={item.id} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-12">
                  <label className="text-[11px] font-medium text-[#5F5358] sm:col-span-6">Add-on name
                    <input aria-label="Add-on name" placeholder="e.g. Moustache trimming" value={item.name} onChange={e => update('addOns', form.addOns.map((row, i) => i === index ? { ...row, name: e.target.value } : row))} className={`${fieldClass} mt-1 text-xs`} />
                  </label>
                  <label className="text-[11px] font-medium text-[#5F5358] sm:col-span-2">Extra duration (minutes)
                    <input aria-label="Extra duration in minutes" type="number" min="1" value={item.durationMin} onChange={e => update('addOns', form.addOns.map((row, i) => i === index ? { ...row, durationMin: Number(e.target.value) } : row))} className={`${fieldClass} mt-1 text-xs`} />
                  </label>
                  <label className="text-[11px] font-medium text-[#5F5358] sm:col-span-3">Add-on price (₹)
                    <input aria-label="Add-on price in rupees" type="number" min="0" value={item.priceInr} onChange={e => update('addOns', form.addOns.map((row, i) => i === index ? { ...row, priceInr: Number(e.target.value) } : row))} className={`${fieldClass} mt-1 text-xs`} />
                  </label>
                  <button type="button" aria-label="Remove add-on" onClick={() => update('addOns', form.addOns.filter((_, i) => i !== index))} className="mb-2 text-lg text-[#9B2C2C] sm:col-span-1">×</button>
                </div>)}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DDD3] pt-4">
              <label className="flex items-center gap-2 text-xs text-[#5F5358]"><input type="checkbox" checked={form.active} onChange={e => update('active', e.target.checked)} className="accent-[#7A3B48]" /> Service active</label>
              <button type="submit" disabled={saving} className="rounded-md bg-[#261E21] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save service'}</button>
            </div>
          </form>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(item => <button key={item} type="button" onClick={() => setFilter(item)} className={`rounded-md border px-3 py-1.5 text-xs font-medium ${filter === item ? 'border-[#7A3B48] bg-[#7A3B48] text-white' : 'border-[#E6DDD3] bg-white text-[#5F5358]'}`}>{item}</button>)}
        </div>

        {loading ? <section className="rounded-lg border border-[#E6DDD3] bg-white p-6 text-sm text-[#5F5358]">Loading services…</section> : visibleServices.length === 0 ? (
          <section className="rounded-lg border border-[#E6DDD3] bg-white p-8 text-center">
            <h2 className="font-semibold">No services found</h2>
            <p className="mt-2 text-sm text-[#7E7176]">{filter === 'All' ? 'Add your first salon service to build the catalogue.' : `No services in the ${filter} category.`}</p>
            {canManage && <button type="button" onClick={() => openEditor()} className="mt-4 rounded-md bg-[#7A3B48] px-4 py-2 text-sm text-white">Add service</button>}
          </section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleServices.map(service => {
              const staffNames = service.eligibleStaffIds.map(id => staff.find(person => person.id === id)?.name).filter(Boolean);
              return <article key={service.id} className="flex flex-col justify-between gap-4 rounded-lg border border-[#E6DDD3] bg-white p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#7E7176]">{service.category} · Rebook every {service.rebookIntervalDays} days · <span className={service.active ? 'text-[#2C5E49]' : 'text-[#8A5312]'}>{service.active ? 'Active' : 'Paused'}</span></p>
                      <h2 className="mt-1 text-xl font-semibold">{service.name}</h2>
                    </div>
                    <div className="shrink-0 text-right"><p className="font-mono font-semibold">{money(service.priceInr)}</p><p className="text-xs text-[#7E7176]">{service.durationMin} min</p></div>
                  </div>
                  {service.description && <p className="mt-3 text-sm leading-relaxed text-[#5F5358]">{service.description}</p>}
                  <p className="mt-3 text-xs text-[#5F5358]"><strong>Eligible staff:</strong> {staffNames.join(', ') || 'All / not assigned'}</p>
                  {service.addOns?.length > 0 && <div className="mt-3 border-t border-[#F0E9E1] pt-3"><p className="mb-2 text-xs font-medium text-[#5F5358]">Optional add-ons</p>{service.addOns.filter(item => item.active).map(item => <div key={item.id} className="flex justify-between gap-3 py-1 text-xs text-[#5F5358]"><span>{item.name}</span><span>+{item.durationMin}m · {money(item.priceInr)}</span></div>)}</div>}
                </div>
                {canManage && <div className="flex justify-end gap-2 border-t border-[#E6DDD3] pt-3"><button type="button" disabled={saving} onClick={() => void toggleActive(service)} className="rounded-md border border-[#D8CEC4] px-3 py-1.5 text-xs disabled:opacity-50">{service.active ? 'Pause' : 'Activate'}</button><button type="button" onClick={() => openEditor(service)} className="rounded-md border border-[#D8CEC4] px-3 py-1.5 text-xs">Edit</button></div>}
              </article>;
            })}
          </div>
        )}
      </div>
    </main>
  );
}
