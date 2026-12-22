import React, { useEffect, useState } from 'react';
import { backendRequest } from '../../firebase/backendClient';

interface Props {
  businessId: string;
  business: Record<string, any>;
  role: string;
  onBack: () => void;
  onSaved: (business: Record<string, any>) => void;
}

export function LiveSettingsView({ businessId, business, role, onBack, onSaved }: Props) {
  const [form, setForm] = useState({
    name: '',
    legalName: '',
    city: '',
    address: '',
    phone: '',
    email: '',
    googleReviewUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({
      name: business.name || '',
      legalName: business.legalName || '',
      city: business.city || '',
      address: business.address || '',
      phone: business.phone || '',
      email: business.email || '',
      googleReviewUrl: business.googleReviewUrl || '',
    });
  }, [business]);

  const update = (field: keyof typeof form, value: string) => {
    setForm(current => ({ ...current, [field]: value }));
    setMessage('');
    setError('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const result = await backendRequest<{ ok: boolean; business: Record<string, any> }>(
        'updateBusinessProfile',
        {
          method: 'POST',
          body: JSON.stringify({ businessId, ...form }),
        },
      );

      if (!result.ok || !result.business) {
        throw new Error('The profile service returned an invalid response.');
      }

      onSaved(result.business);
      setMessage('Salon profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save salon profile.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    'mt-1 w-full rounded-md border border-[#D8CEC4] bg-white px-3 py-2.5 text-sm text-[#261E21] outline-none focus:border-[#8A747B]';

  const fields: { key: keyof typeof form; label: string; type?: string }[] = [
    { key: 'name', label: 'Salon name' },
    { key: 'legalName', label: 'Legal business name' },
    { key: 'city', label: 'City' },
    { key: 'phone', label: 'Business phone', type: 'tel' },
    { key: 'email', label: 'Business email', type: 'email' },
    { key: 'googleReviewUrl', label: 'Google review link', type: 'url' },
  ];

  return (
    <main className="min-h-screen bg-[#FAF8F5] text-[#1F191C]">
      <header className="border-b border-[#E6DDD3] bg-white">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-5 py-4 sm:px-8">
          <div>
            <p className="font-editorial text-2xl font-semibold">BeautyParlour</p>
            <p className="mt-1 text-xs text-[#7E7176]">LIVE SALON SETTINGS</p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-[#D8CEC4] px-4 py-2 text-sm hover:bg-[#FAF8F5]"
          >
            Back to dashboard
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-[900px] space-y-6 px-5 py-8 sm:px-8">
        <section>
          <p className="text-xs font-medium uppercase tracking-widest text-[#8A747B]">
            Business configuration
          </p>
          <h1 className="mt-2 font-editorial text-3xl font-semibold">Salon profile</h1>
          <p className="mt-2 text-sm text-[#6E6266]">
            Manage the business information associated with this live salon workspace.
          </p>
        </section>

        <form onSubmit={save} className="rounded-lg border border-[#E6DDD3] bg-white p-5 sm:p-7">
          <div className="grid gap-5 sm:grid-cols-2">
            {fields.map(field => (
              <label key={field.key} className="block text-sm font-medium text-[#5F5358]">
                {field.label}
                <input
                  type={field.type || 'text'}
                  value={form[field.key]}
                  onChange={event => update(field.key, event.target.value)}
                  className={fieldClass}
                  maxLength={field.key === 'googleReviewUrl' ? 2048 : 160}
                  disabled={role !== 'owner'}
                />
              </label>
            ))}

            <label className="block text-sm font-medium text-[#5F5358] sm:col-span-2">
              Salon address
              <textarea
                value={form.address}
                onChange={event => update('address', event.target.value)}
                className={fieldClass}
                rows={3}
                maxLength={500}
                disabled={role !== 'owner'}
              />
            </label>
          </div>

          <div className="mt-6 rounded-md bg-[#FAF8F5] p-4 text-xs leading-relaxed text-[#6E6266]">
            <p><strong>Business ID:</strong> {businessId}</p>
            <p className="mt-1"><strong>Timezone:</strong> {business.timezone || 'Asia/Kolkata'}</p>
            <p className="mt-1"><strong>Currency:</strong> {business.currency || 'INR'}</p>
            <p className="mt-2">Business ID, timezone and currency are protected settings.</p>
          </div>

          {message && <p className="mt-4 text-sm text-green-700">{message}</p>}
          {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {role === 'owner' ? (
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#261E21] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save salon profile'}
              </button>
            ) : (
              <p className="text-sm text-[#7E7176]">Only the salon owner can edit business profile details.</p>
            )}
            <button
              type="button"
              onClick={onBack}
              className="rounded-md border border-[#D8CEC4] px-5 py-2.5 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
