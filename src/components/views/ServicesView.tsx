import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { validateServiceInput } from '../../domain/validation';
import type { ServiceAddOn, ServiceItem } from '../../types/domain';
import { createDemoId, formatINR } from '../../utils/format';
import {
  Field,
  Modal,
  Panel,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  inputClass,
} from '../ui/Surface';

const CATEGORIES: Array<'All' | ServiceItem['category']> = [
  'All',
  'Hair',
  'Skin',
  'Nails',
  'Bridal',
  'Spa',
  'Grooming',
];

export function ServicesView() {
  const { db, activeBusinessId, activeSettings, repository, refreshDb, actor, canManageCatalog, notify } =
    useApp();

  const [categoryFilter, setCategoryFilter] = useState<'All' | ServiceItem['category']>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceItem['category']>('Hair');
  const [description, setDescription] = useState('');
  const [durationMin, setDurationMin] = useState('60');
  const [priceInr, setPriceInr] = useState('1800');
  const [rebookDays, setRebookDays] = useState('45');
  const [eligibleStaffIds, setEligibleStaffIds] = useState<string[]>([]);
  const [addOns, setAddOns] = useState<ServiceAddOn[]>([]);
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const tenantStaff = useMemo(
    () => db.staff.filter((s) => s.businessId === activeBusinessId),
    [db.staff, activeBusinessId]
  );
  const tenantServices = useMemo(
    () =>
      db.services.filter(
        (s) =>
          s.businessId === activeBusinessId &&
          (categoryFilter === 'All' || s.category === categoryFilter)
      ),
    [db.services, activeBusinessId, categoryFilter]
  );

  const openEditor = (svc?: ServiceItem) => {
    setErrors({});
    if (svc) {
      setEditing(svc);
      setName(svc.name);
      setCategory(svc.category);
      setDescription(svc.description);
      setDurationMin(String(svc.durationMin));
      setPriceInr(String(svc.priceInr));
      setRebookDays(String(svc.rebookIntervalDays));
      setEligibleStaffIds(svc.eligibleStaffIds);
      setAddOns(svc.addOns);
      setActive(svc.active);
    } else {
      setEditing(null);
      setName('');
      setCategory('Hair');
      setDescription('');
      setDurationMin('60');
      setPriceInr('1500');
      setRebookDays('45');
      setEligibleStaffIds(tenantStaff.slice(0, 1).map((s) => s.id));
      setAddOns([]);
      setActive(true);
    }
    setModalOpen(true);
  };

  const toggleActiveQuick = (svc: ServiceItem) => {
    repository.upsertService(activeBusinessId, { ...svc, active: !svc.active }, actor);
    refreshDb();
    notify('info', svc.active ? 'Service paused' : 'Service activated', svc.name);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const v = validateServiceInput({
      name,
      durationMin: Number(durationMin),
      priceInr: Number(priceInr),
    });
    if (Object.keys(v).length > 0) {
      setErrors(v);
      return;
    }

    repository.upsertService(
      activeBusinessId,
      {
        id: editing?.id,
        name: name.trim(),
        category,
        description: description.trim(),
        durationMin: Number(durationMin),
        priceInr: Number(priceInr),
        rebookIntervalDays: Number(rebookDays) || 45,
        eligibleStaffIds: eligibleStaffIds.length ? eligibleStaffIds : tenantStaff.map((s) => s.id),
        addOns,
        active,
      },
      actor
    );
    refreshDb();
    setModalOpen(false);
    notify('success', editing ? 'Service updated' : 'Service created', name.trim());
  };

  const addAddOnRow = () => {
    setAddOns((prev) => [
      ...prev,
      { id: createDemoId('ao'), name: '', durationMin: 15, priceInr: 500, active: true },
    ]);
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Services & Add-ons"
        subtitle={`Categories, INR pricing, duration, staff eligibility, and add-ons. Missed-call booking allows at most ${activeSettings.missedCallMaxAddOns} add-on and snapshots price/duration at booking time.`}
        action={
          <PrimaryButton
            type="button"
            disabled={!canManageCatalog}
            title={canManageCatalog ? 'Add a new service' : 'Owner or Manager role required'}
            onClick={() => openEditor()}
          >
            <Plus className="w-4 h-4" />
            Add service
          </PrimaryButton>
        }
      />

      <div className="flex items-center gap-1.5 flex-wrap">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategoryFilter(c)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              categoryFilter === c
                ? 'bg-[#7A3B48] text-white border-[#7A3B48]'
                : 'bg-[#FFFFFF] text-[#5F5358] border-[#E6DDD3] hover:text-[#1F191C]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {tenantServices.map((svc) => {
          const staffNames = svc.eligibleStaffIds
            .map((id) => tenantStaff.find((s) => s.id === id)?.name)
            .filter(Boolean)
            .join(', ');
          return (
            <Panel key={svc.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#7E7176]">
                      {svc.category} · Rebook every {svc.rebookIntervalDays} days ·{' '}
                      <span className={svc.active ? 'text-[#2C5E49]' : 'text-[#8A5312]'}>
                        {svc.active ? 'Active' : 'Paused'}
                      </span>
                    </p>
                    <h2 className="text-xl font-semibold text-[#1F191C] mt-0.5">{svc.name}</h2>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-base font-semibold tabular-nums text-[#1F191C]">
                      {formatINR(svc.priceInr)}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-[#7E7176]">
                      {svc.durationMin} min
                    </p>
                  </div>
                </div>
                <p className="text-sm text-[#5F5358] leading-relaxed">{svc.description}</p>
                <p className="text-xs text-[#5F5358]">
                  <span className="font-medium text-[#1F191C]">Eligible staff:</span>{' '}
                  {staffNames || 'None assigned'}
                </p>

                {svc.addOns.length > 0 && (
                  <div className="pt-2 border-t border-[#F0E9E1] space-y-1">
                    <p className="text-xs font-medium text-[#5F5358]">Optional add-ons</p>
                    {svc.addOns.map((ao) => (
                      <div
                        key={ao.id}
                        className="flex items-center justify-between text-xs text-[#5F5358]"
                      >
                        <span>{ao.name}</span>
                        <span className="font-mono tabular-nums">
                          +{ao.durationMin}m · {formatINR(ao.priceInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6DDD3]">
                <SecondaryButton
                  type="button"
                  disabled={!canManageCatalog}
                  onClick={() => toggleActiveQuick(svc)}
                  className="py-1.5 px-3 text-xs"
                >
                  {svc.active ? 'Pause' : 'Activate'}
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  disabled={!canManageCatalog}
                  onClick={() => openEditor(svc)}
                  className="py-1.5 px-3 text-xs"
                >
                  Edit
                </SecondaryButton>
              </div>
            </Panel>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Service' : 'Add Service'}
        subtitle="Existing appointments retain their original price and duration snapshots."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Field label="Service name" error={errors.name}>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Category">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ServiceItem['category'])}
                className={inputClass}
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Description">
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClass}
            />
          </Field>

          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Duration (min)" error={errors.durationMin}>
              <input
                type="number"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field label="Price (INR)" error={errors.priceInr}>
              <input
                type="number"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field label="Rebook interval (days)">
              <input
                type="number"
                value={rebookDays}
                onChange={(e) => setRebookDays(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#5F5358]">Eligible staff</span>
            <div className="flex flex-wrap gap-2">
              {tenantStaff.map((st) => {
                const checked = eligibleStaffIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs cursor-pointer ${
                      checked
                        ? 'bg-[#F5ECEE] border-[#7A3B48] text-[#1F191C]'
                        : 'bg-[#FAF8F5] border-[#E6DDD3] text-[#5F5358]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setEligibleStaffIds((prev) =>
                          prev.includes(st.id) ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                        )
                      }
                      className="accent-[#7A3B48]"
                    />
                    {st.name}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E6DDD3]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5F5358]">Add-ons</span>
              <button
                type="button"
                onClick={addAddOnRow}
                className="text-xs font-medium text-[#7A3B48] hover:underline"
              >
                + Add row
              </button>
            </div>
            {addOns.map((ao, idx) => (
              <div key={ao.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Add-on name"
                  value={ao.name}
                  onChange={(e) =>
                    setAddOns((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                    )
                  }
                  className={`${inputClass} col-span-6 text-xs py-1.5`}
                />
                <input
                  type="number"
                  placeholder="Min"
                  value={ao.durationMin}
                  onChange={(e) =>
                    setAddOns((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, durationMin: Number(e.target.value) } : x
                      )
                    )
                  }
                  className={`${inputClass} col-span-2 text-xs py-1.5 tabular-nums`}
                />
                <input
                  type="number"
                  placeholder="INR"
                  value={ao.priceInr}
                  onChange={(e) =>
                    setAddOns((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, priceInr: Number(e.target.value) } : x
                      )
                    )
                  }
                  className={`${inputClass} col-span-3 text-xs py-1.5 tabular-nums`}
                />
                <button
                  type="button"
                  onClick={() => setAddOns((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-xs text-[#9B2C2C] hover:underline"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6DDD3]">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save service</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
