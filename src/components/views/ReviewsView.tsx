import React, { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ReviewRecord } from '../../types/domain';
import { formatDateTimeIST } from '../../utils/format';
import {
  Field,
  Modal,
  Panel,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  inputClass,
} from '../ui/Surface';

export function ReviewsView() {
  const { db, activeBusiness, activeBusinessId, activeSettings, repository, refreshDb, actor, notify } =
    useApp();

  const [simReview, setSimReview] = useState<ReviewRecord | null>(null);
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');

  const reviews = useMemo(
    () => db.reviews.filter((r) => r.businessId === activeBusinessId),
    [db.reviews, activeBusinessId]
  );

  const handleRequestSend = (rev: ReviewRecord) => {
    const res = repository.sendReviewRequest(activeBusinessId, rev.id, actor);
    if (res.ok && res.data) {
      refreshDb();
      notify(
        res.data.status === 'cooldown_blocked' ? 'warning' : 'success',
        res.data.status === 'cooldown_blocked' ? 'Blocked by 90-day / 2h rule' : 'Review prompt simulated',
        res.data.reason
      );
    }
  };

  const handleResponseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!simReview) return;
    const res = repository.submitDemoReviewResponse(activeBusinessId, simReview.id, rating, feedback, actor);
    if (res.ok && res.data) {
      refreshDb();
      notify(
        res.data.route === 'google_redirect' ? 'success' : 'warning',
        res.data.route === 'google_redirect'
          ? '4–5★ routed to Google Review URL'
          : '1–3★ routed to Private Owner Alert',
        res.data.route === 'google_redirect'
          ? `Demo target: ${activeBusiness.googleReviewUrl}`
          : 'Notification logged privately without redirecting to Google.'
      );
      setSimReview(null);
      setFeedback('');
      setRating(5);
    }
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Reviews & Feedback"
        subtitle={`Triggered ${activeSettings.reviewDelayHours} hours after appointment completion · Max 1 request per customer per ${activeSettings.reviewCooldownDays} days · 4–5★ to Google URL, 1–3★ private owner alert.`}
      />

      <Panel className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5F5358]">
        <span>
          Configured Google review URL (demo placeholder):{' '}
          <span className="font-mono text-[#1F191C]">{activeBusiness.googleReviewUrl}</span>
        </span>
        <span className="font-mono text-[#7E7176] whitespace-nowrap">BP-04 · Not connected</span>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E6DDD3] text-xs font-medium text-[#7E7176] bg-[#FAF8F5]">
                <th className="py-2.5 px-5">Customer · Service</th>
                <th className="py-2.5 px-3">Scheduled (IST)</th>
                <th className="py-2.5 px-3">Rating</th>
                <th className="py-2.5 px-3">Route / Status</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E9E1]">
              {reviews.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAF8F5]">
                  <td className="py-3 px-5">
                    <span className="font-medium text-[#1F191C] block">{r.customerName}</span>
                    <span className="text-xs text-[#5F5358]">{r.serviceName}</span>
                    {r.feedback && (
                      <p className="text-xs text-[#7E7176] mt-1 max-w-md italic">“{r.feedback}”</p>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums text-[#5F5358] whitespace-nowrap">
                    {formatDateTimeIST(r.scheduledFor)}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                    {r.rating ? `${r.rating} / 5` : 'Awaiting'}
                  </td>
                  <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        r.route === 'google_redirect'
                          ? 'text-[#2C5E49]'
                          : r.route === 'private_alert'
                          ? 'text-[#9B2C2C]'
                          : r.route === 'cooldown_blocked'
                          ? 'text-[#8A5312]'
                          : 'text-[#5F5358]'
                      }
                    >
                      {r.route === 'google_redirect'
                        ? 'Google URL (4–5★)'
                        : r.route === 'private_alert'
                        ? 'Private alert (1–3★)'
                        : r.route === 'cooldown_blocked'
                        ? 'Cooldown blocked'
                        : r.route === 'sent_demo'
                        ? 'Sent (demo)'
                        : 'Pending 2h trigger'}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                    {r.route === 'pending_send' && (
                      <SecondaryButton
                        type="button"
                        onClick={() => handleRequestSend(r)}
                        className="py-1 px-2.5 text-xs"
                      >
                        Check & send (demo)
                      </SecondaryButton>
                    )}
                    {!r.rating && (
                      <SecondaryButton
                        type="button"
                        onClick={() => {
                          setSimReview(r);
                          setRating(5);
                          setFeedback('');
                        }}
                        className="py-1 px-2.5 text-xs"
                      >
                        Simulate rating
                      </SecondaryButton>
                    )}
                  </td>
                </tr>
              ))}
              {reviews.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[#7E7176]">
                    No review records for this tenant yet. Complete an appointment to queue a 2h check.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={Boolean(simReview)}
        onClose={() => setSimReview(null)}
        title={`Simulate Customer Rating · ${simReview?.customerName || ''}`}
        subtitle="4–5 stars preview the Google review redirect; 1–3 stars create a private owner alert."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleResponseSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#5F5358]">Star rating</span>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`Rate ${n} stars`}
                  className={`p-2 rounded-md border transition-colors ${
                    rating >= n
                      ? 'bg-[#F5ECEE] border-[#7A3B48] text-[#7A3B48]'
                      : 'bg-[#FAF8F5] border-[#E6DDD3] text-[#BDB0A5]'
                  }`}
                >
                  <Star className="w-5 h-5" fill={rating >= n ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
            <p className="text-xs text-[#5F5358] pt-1">
              Routing outcome:{' '}
              <span className="font-medium text-[#1F191C]">
                {rating >= 4 ? 'Google review URL redirect' : 'Private feedback + owner alert'}
              </span>
            </p>
          </div>
          <Field label="Optional feedback comment">
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Share demo feedback..."
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setSimReview(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Submit demo rating</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
