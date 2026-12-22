import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AUTOMATION_WORKFLOWS } from '../../data/mockSeed';
import { FUTURE_API_CONTRACTS } from '../../repositories/interfaces';
import { useApp } from '../../context/AppContext';
import type { WorkflowId } from '../../types/domain';
import { formatDateTimeIST } from '../../utils/format';
import { Panel, SecondaryButton, SectionTitle } from '../ui/Surface';

export function AutomationView() {
  const { db, activeBusinessId, repository, refreshDb, actor, notify } = useApp();
  const [expanded, setExpanded] = useState<WorkflowId | null>('BP-01');
  const [showContracts, setShowContracts] = useState(false);

  const logs = useMemo(
    () => db.automationLogs.filter((l) => l.businessId === activeBusinessId),
    [db.automationLogs, activeBusinessId]
  );
  const events = useMemo(
    () => db.events.filter((e) => e.businessId === activeBusinessId),
    [db.events, activeBusinessId]
  );

  const handleDryRun = (workflowId: WorkflowId) => {
    const res = repository.simulateWorkflowRun(activeBusinessId, workflowId, actor);
    if (res.ok && res.data) {
      refreshDb();
      notify('info', `${workflowId} dry-run logged`, 'Simulated locally — no external webhook or n8n instance called.');
    }
  };

  const handleEventAction = (eventId: string, action: 'claim' | 'ack' | 'fail') => {
    const res = repository.processOutboxEvent(activeBusinessId, eventId, action, actor);
    if (res.ok && res.data) {
      refreshDb();
      notify('info', `Outbox event ${action}ed`, `New status: ${res.data.status}`);
    }
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Automation Centre"
        subtitle="Five n8n workflow blueprints (BP-01 through BP-05). All workflows are Not connected / Demo. n8n orchestrates via secure backend APIs only and never writes critical booking records directly."
        action={
          <SecondaryButton type="button" onClick={() => setShowContracts((v) => !v)}>
            {showContracts ? 'Hide API contracts' : 'View 20 API stubs'}
          </SecondaryButton>
        }
      />

      {/* Five Workflow Cards */}
      <div className="space-y-3">
        {AUTOMATION_WORKFLOWS.map((wf) => {
          const isOpen = expanded === wf.id;
          const wfLogs = logs.filter((l) => l.workflowId === wf.id);
          const lastLog = wfLogs[0];
          return (
            <Panel key={wf.id} className="overflow-hidden">
              <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#7E7176] font-mono">
                    <span className="font-semibold text-[#7A3B48]">{wf.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#8A5312] font-medium">{wf.status}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {lastLog ? `Last dry-run: ${formatDateTimeIST(lastLog.timestamp)}` : wf.lastRunLabel}
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold text-[#1F191C]">{wf.name}</h2>
                  <p className="text-sm text-[#5F5358]">{wf.purpose}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <SecondaryButton
                    type="button"
                    onClick={() => handleDryRun(wf.id)}
                    className="py-1.5 px-3 text-xs"
                  >
                    Dry-run (Demo)
                  </SecondaryButton>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : wf.id)}
                    aria-expanded={isOpen}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5F5358] hover:text-[#1F191C] border border-[#E6DDD3] rounded-md"
                  >
                    {isOpen ? 'Hide' : 'Config & logs'}
                    {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="px-5 py-4 border-t border-[#E6DDD3] bg-[#FAF8F5] grid lg:grid-cols-2 gap-5 text-xs">
                  <div className="space-y-3">
                    <div>
                      <p className="font-medium text-[#1F191C]">Trigger / Schedule</p>
                      <p className="font-mono text-[#5F5358] mt-0.5">{wf.scheduleOrTrigger}</p>
                    </div>
                    <div>
                      <p className="font-medium text-[#1F191C]">Planned configuration (no secrets)</p>
                      <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
                        {Object.entries(wf.configSummary).map(([k, v]) => (
                          <React.Fragment key={k}>
                            <dt className="text-[#7E7176]">{k}</dt>
                            <dd className="font-mono text-[#1F191C]">{String(v)}</dd>
                          </React.Fragment>
                        ))}
                      </dl>
                    </div>
                    <div>
                      <p className="font-medium text-[#1F191C]">API contracts used (stub only)</p>
                      <p className="font-mono text-[#5F5358] mt-0.5 leading-relaxed">
                        {wf.apiEndpointsUsed.join(' · ')}
                      </p>
                    </div>
                    <p className="text-[#7E7176]">{wf.jsonImportStatus}</p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <p className="font-medium text-[#1F191C]">Safety guardrails</p>
                      <ul className="mt-1 space-y-1 text-[#5F5358] list-disc pl-4">
                        {wf.safetyRules.map((rule) => (
                          <li key={rule}>{rule}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-medium text-[#1F191C]">Local demo logs ({wfLogs.length})</p>
                      {wfLogs.length === 0 ? (
                        <p className="text-[#7E7176] mt-1">Click Dry-run to generate a local simulation log.</p>
                      ) : (
                        <ul className="mt-1 space-y-1.5 max-h-40 overflow-y-auto">
                          {wfLogs.slice(0, 5).map((l) => (
                            <li key={l.id} className="p-2 rounded bg-[#FFFFFF] border border-[#E6DDD3]">
                              <span className="font-mono text-[#7E7176]">
                                {formatDateTimeIST(l.timestamp)} · {l.status}
                              </span>
                              <p className="text-[#1F191C] mt-0.5">{l.summary}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          );
        })}
      </div>

      {/* Transactional Outbox Demo */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6DDD3]">
          <h2 className="text-xl font-semibold text-[#1F191C]">Transactional Outbox Queue (Demo)</h2>
          <p className="text-xs text-[#5F5358]">
            Simulates claim → ack / fail retry with bounded backoff (max 3 attempts) and dead-letter transition.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E6DDD3] text-[#7E7176] bg-[#FAF8F5]">
                <th className="py-2.5 px-5">Event Type</th>
                <th className="py-2.5 px-3">Summary</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Attempts</th>
                <th className="py-2.5 px-5 text-right">Simulate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E9E1]">
              {events.slice(0, 10).map((evt) => (
                <tr key={evt.id} className="hover:bg-[#FAF8F5]">
                  <td className="py-2.5 px-5 font-mono text-[#1F191C] whitespace-nowrap">
                    {evt.eventType}
                  </td>
                  <td className="py-2.5 px-3 text-[#5F5358]">
                    {evt.payloadSummary}
                    {evt.lastError && <p className="text-[#9B2C2C] mt-0.5">{evt.lastError}</p>}
                  </td>
                  <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                    <span
                      className={
                        evt.status === 'acked'
                          ? 'text-[#2C5E49]'
                          : evt.status === 'dead_letter' || evt.status === 'failed'
                          ? 'text-[#9B2C2C]'
                          : 'text-[#8A5312]'
                      }
                    >
                      {evt.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {evt.attempts}/{evt.maxAttempts}
                  </td>
                  <td className="py-2.5 px-5 text-right whitespace-nowrap space-x-2">
                    {evt.status !== 'acked' && evt.status !== 'dead_letter' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleEventAction(evt.id, 'claim')}
                          className="text-[#1F191C] font-medium hover:underline"
                        >
                          Claim
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEventAction(evt.id, 'ack')}
                          className="text-[#2C5E49] font-medium hover:underline"
                        >
                          Ack
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEventAction(evt.id, 'fail')}
                          className="text-[#9B2C2C] font-medium hover:underline"
                        >
                          Fail
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Stub API Contracts Catalogue */}
      {showContracts && (
        <Panel className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6DDD3]">
            <h2 className="text-xl font-semibold text-[#1F191C]">Future REST API Contracts (Stub Only — Do Not Call)</h2>
            <p className="text-xs text-[#5F5358]">
              Standardized ApiEnvelope responses, ISO-8601 timestamps, strict validation, RBAC authorization, and Idempotency-Key support.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6DDD3] text-[#7E7176] bg-[#FAF8F5]">
                  <th className="py-2 px-5">Method</th>
                  <th className="py-2 px-3">Path</th>
                  <th className="py-2 px-3">Auth</th>
                  <th className="py-2 px-3">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E9E1]">
                {FUTURE_API_CONTRACTS.map((c) => (
                  <tr key={`${c.method}-${c.path}`}>
                    <td className="py-2 px-5 font-mono font-semibold text-[#7A3B48]">{c.method}</td>
                    <td className="py-2 px-3 font-mono text-[#1F191C] whitespace-nowrap">{c.path}</td>
                    <td className="py-2 px-3 text-[#5F5358] whitespace-nowrap">{c.auth}</td>
                    <td className="py-2 px-3 text-[#5F5358]">{c.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
