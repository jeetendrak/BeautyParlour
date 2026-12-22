import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { StaffMember } from '../../types/domain';
import { createDemoId, formatDateShort, formatTime12h } from '../../utils/format';
import { getTodayIST } from '../../data/mockSeed';
import {
  Field,
  Modal,
  Panel,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StaffAvatar,
  inputClass,
} from '../ui/Surface';

export function StaffView() {
  const { db, activeBusinessId, repository, refreshDb, actor, canManageCatalog, notify } = useApp();
  const today = getTodayIST();

  const [leaveModalStaff, setLeaveModalStaff] = useState<StaffMember | null>(null);
  const [leaveDate, setLeaveDate] = useState(today);
  const [leaveReason, setLeaveReason] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [phone, setPhone] = useState('+9198');
  const [email, setEmail] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [shiftStart, setShiftStart] = useState('10:00');
  const [shiftEnd, setShiftEnd] = useState('19:30');

  const tenantStaff = useMemo(
    () => db.staff.filter((s) => s.businessId === activeBusinessId),
    [db.staff, activeBusinessId]
  );

  const utilizationByStaff = useMemo(() => {
    const map: Record<string, { bookedMin: number; count: number; pct: number }> = {};
    for (const s of tenantStaff) {
      const activeAppts = db.appointments.filter(
        (a) =>
          a.businessId === activeBusinessId &&
          a.staffId === s.id &&
          a.date === today &&
          a.status !== 'cancelled' &&
          a.status !== 'no_show'
      );
      const bookedMin = activeAppts.reduce((sum, a) => sum + a.totalDurationMin, 0);
      map[s.id] = {
        bookedMin,
        count: activeAppts.length,
        pct: Math.min(100, Math.round((bookedMin / 480) * 100)),
      };
    }
    return map;
  }, [tenantStaff, db.appointments, activeBusinessId, today]);

  const handleAddLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveModalStaff || !leaveReason.trim()) return;
    repository.upsertStaff(
      activeBusinessId,
      {
        ...leaveModalStaff,
        leaves: [
          ...leaveModalStaff.leaves,
          { id: createDemoId('lv'), date: leaveDate, reason: leaveReason.trim(), status: 'pending' },
        ],
      },
      actor
    );
    refreshDb();
    notify('success', 'Leave recorded (Demo)', `${leaveModalStaff.name} · ${formatDateShort(leaveDate)}`);
    setLeaveModalStaff(null);
    setLeaveReason('');
  };

  const handleApproveLeave = (staff: StaffMember, leaveId: string) => {
    repository.upsertStaff(
      activeBusinessId,
      {
        ...staff,
        leaves: staff.leaves.map((l) => (l.id === leaveId ? { ...l, status: 'approved' } : l)),
      },
      actor
    );
    refreshDb();
    notify('success', 'Leave approved', `${staff.name}`);
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
    repository.upsertStaff(
      activeBusinessId,
      {
        name: name.trim(),
        title: title.trim() || 'Stylist',
        phone: phone.trim(),
        email: email.trim(),
        initials: initials || 'ST',
        skills: skillsText
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        workingDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
        shiftStart,
        shiftEnd,
        breaks: [],
        leaves: [],
        active: true,
      },
      actor
    );
    refreshDb();
    setAddOpen(false);
    setName('');
    setTitle('');
    setEmail('');
    setSkillsText('');
    notify('success', 'Staff member added (Demo)', name.trim());
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Staff & Utilization"
        subtitle="Profiles, skills, shift schedules, breaks, leave requests, and today's computed floor utilization."
        action={
          <PrimaryButton
            type="button"
            disabled={!canManageCatalog}
            onClick={() => setAddOpen(true)}
          >
            <Plus className="w-4 h-4" />
            Add staff
          </PrimaryButton>
        }
      />

      <div className="grid md:grid-cols-2 gap-4">
        {tenantStaff.map((s) => {
          const u = utilizationByStaff[s.id] || { bookedMin: 0, count: 0, pct: 0 };
          return (
            <Panel key={s.id} className="p-5 space-y-4">
              <div className="flex items-start gap-3.5">
                <StaffAvatar src={s.avatarUrl} name={s.name} initials={s.initials} size="lg" />
                <div className="flex-1 min-w-0">
                  <h2 className="text-xl font-semibold text-[#1F191C]">{s.name}</h2>
                  <p className="text-xs text-[#5F5358]">{s.title}</p>
                  <p className="text-xs text-[#7E7176] font-mono mt-1">
                    {s.phone} · {formatTime12h(s.shiftStart)}–{formatTime12h(s.shiftEnd)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-lg font-semibold tabular-nums text-[#1F191C]">
                    {u.pct}%
                  </p>
                  <p className="text-[11px] text-[#7E7176] tabular-nums">
                    {u.count} appts · {u.bookedMin}m
                  </p>
                </div>
              </div>

              <div className="h-1.5 w-full bg-[#F2EDE6] rounded-full overflow-hidden">
                <div className="h-full bg-[#7A3B48] rounded-full" style={{ width: `${u.pct}%` }} />
              </div>

              <div className="space-y-1.5 text-xs text-[#5F5358]">
                <p>
                  <span className="font-medium text-[#1F191C]">Skills:</span>{' '}
                  {s.skills.join(' · ') || 'General salon'}
                </p>
                <p>
                  <span className="font-medium text-[#1F191C]">Working days:</span>{' '}
                  {s.workingDays.map((d) => d.toUpperCase()).join(', ')}
                </p>
                <p>
                  <span className="font-medium text-[#1F191C]">Breaks:</span>{' '}
                  {s.breaks.length > 0
                    ? s.breaks.map((b) => `${b.label} (${b.start}–${b.end})`).join(' · ')
                    : 'None configured'}
                </p>
              </div>

              <div className="pt-3 border-t border-[#E6DDD3] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#5F5358]">Upcoming leave</span>
                  <button
                    type="button"
                    disabled={!canManageCatalog}
                    onClick={() => setLeaveModalStaff(s)}
                    className="text-xs font-medium text-[#7A3B48] hover:underline disabled:opacity-50"
                  >
                    + Log leave
                  </button>
                </div>
                {s.leaves.length === 0 ? (
                  <p className="text-xs text-[#7E7176]">No upcoming leave entries.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {s.leaves.map((l) => (
                      <li
                        key={l.id}
                        className="flex items-center justify-between text-xs text-[#5F5358]"
                      >
                        <span>
                          <span className="font-mono text-[#1F191C]">{formatDateShort(l.date)}</span> ·{' '}
                          {l.reason}
                        </span>
                        {l.status === 'pending' && canManageCatalog ? (
                          <button
                            type="button"
                            onClick={() => handleApproveLeave(s, l.id)}
                            className="text-[#2C5E49] font-medium hover:underline"
                          >
                            Approve
                          </button>
                        ) : (
                          <span
                            className={
                              l.status === 'approved' ? 'text-[#2C5E49]' : 'text-[#8A5312]'
                            }
                          >
                            {l.status}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Panel>
          );
        })}
      </div>

      <Modal
        open={Boolean(leaveModalStaff)}
        onClose={() => setLeaveModalStaff(null)}
        title={`Log Leave · ${leaveModalStaff?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddLeave} className="space-y-4">
          <Field label="Leave date">
            <input
              type="date"
              value={leaveDate}
              onChange={(e) => setLeaveDate(e.target.value)}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Reason">
            <input
              type="text"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="e.g. Training workshop"
              className={inputClass}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setLeaveModalStaff(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save leave</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Staff Member" maxWidth="max-w-lg">
        <form onSubmit={handleAddStaff} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Full name">
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required />
            </Field>
            <Field label="Title">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Senior Stylist" className={inputClass} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Phone">
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputClass} font-mono`} />
            </Field>
            <Field label="Email">
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Skills (comma separated)">
            <input value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="Haircut, Colour, Spa" className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Shift start">
              <input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Shift end">
              <input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setAddOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Add staff</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
