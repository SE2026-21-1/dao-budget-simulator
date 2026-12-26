import { useRef, useState } from "react";
import { LIMITS } from "../../../simulator/index";
import type { ScenarioComparison } from "../../../simulator/index";
import GovernanceAddress from "../components/GovernanceAddress";
import WhatIfResults from "../components/WhatIfResults";
import { importScenario, scenarioErrorMessage, scenarioPreset, simulateDraft, type PlanDraft, type Preset, type ProposalDraft, type ScenarioDraft, type StepDraft } from "../data/whatIf";

const PAGE_SIZE = 5;
function lastPage(count: number) { return Math.max(0, Math.ceil(count / PAGE_SIZE) - 1); }
function PageControls({ page, count, label, onChange }: { page: number; count: number; label: string; onChange: (page: number) => void }) {
  if (count <= PAGE_SIZE) return null;
  return <nav className="what-if-row" aria-label={label}>
    <button type="button" aria-label={`${label}: trước`} disabled={page === 0} onClick={() => onChange(page - 1)}>←</button>
    <span>{label} · {page + 1}/{lastPage(count) + 1}</span>
    <button type="button" aria-label={`${label}: sau`} disabled={page === lastPage(count)} onClick={() => onChange(page + 1)}>→</button>
  </nav>;
}

function ProposalSelect({ id, label, proposals, value, onChange }: { id: string; label: string; proposals: ProposalDraft[]; value: string; onChange: (value: string) => void }) {
  const [search, setSearch] = useState("");
  const [requestedPage, setPage] = useState(0);
  const matches = proposals.filter(proposal => proposal.proposalId.toLowerCase().includes(search.toLowerCase()));
  const page = Math.min(requestedPage, lastPage(matches.length));
  const visible = matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const selected = proposals.find(proposal => proposal.key === value);
  const option = (proposal: ProposalDraft) => <option key={proposal.key} value={proposal.key}>{proposal.proposalId || `Đề xuất ${proposals.indexOf(proposal) + 1} chưa có nhãn`}</option>;
  return <>
    {proposals.length > PAGE_SIZE && <input aria-label={`Tìm đề xuất · ${label}`} placeholder="Tìm Proposal ID" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />}
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Chọn đề xuất</option>
      {!selected && value !== "" && <option value={value}>Đề xuất đã xóa — cần chọn lại</option>}
      {selected && !visible.some(proposal => proposal.key === value) && option(selected)}
      {visible.map(option)}
    </select>
    {search && matches.length === 0 && <small>Không có đề xuất phù hợp. Lựa chọn hiện tại được giữ nguyên.</small>}
    <PageControls page={page} count={matches.length} label={`Lựa chọn · ${label}`} onChange={setPage} />
  </>;
}

export default function WhatIfPage() {
  const [draft, setDraft] = useState<ScenarioDraft>(() => scenarioPreset("order"));
  const [comparison, setComparison] = useState<ScenarioComparison | null>(null);
  const [error, setError] = useState("");
  const [json, setJSON] = useState("");
  const [importError, setImportError] = useState("");
  const [requestedProposalPage, setProposalPage] = useState(0);
  const [stepPages, setStepPages] = useState<Record<string, number>>({});
  const proposalPage = Math.min(requestedProposalPage, lastPage(draft.proposals.length));
  const nextKey = useRef(0);
  const key = () => `new-${++nextKey.current}`;
  function update(change: (current: ScenarioDraft) => ScenarioDraft) {
    setDraft(change); setComparison(null); setError("");
  }
  function proposalChange(proposalKey: string, patch: Partial<ProposalDraft>) {
    update(current => ({ ...current, proposals: current.proposals.map(proposal => proposal.key === proposalKey ? { ...proposal, ...patch } : proposal) }));
  }
  function planChange(planKey: string, change: (plan: PlanDraft) => PlanDraft) {
    update(current => ({ ...current, plans: current.plans.map(plan => plan.key === planKey ? change(plan) : plan) }));
  }
  function addProposal() {
    setProposalPage(Math.floor(draft.proposals.length / PAGE_SIZE));
    update(current => ({ ...current, proposals: [...current.proposals, { key: key(), proposalId: "", recipient: "", amount: "", requestId: "", executionAllowed: false }] }));
  }
  function addStep(plan: PlanDraft, kind: StepDraft["kind"]) {
    setStepPages(current => ({ ...current, [plan.key]: Math.floor(plan.steps.length / PAGE_SIZE) }));
    planChange(plan.key, current => ({ ...current, steps: [...current.steps, kind === "execute"
      ? { key: key(), kind, proposalKey: draft.proposals[0].key }
      : { key: key(), kind, amount: "" }] }));
  }
  function addPlan() {
    const planKey = key();
    update(current => {
      const names = new Set(current.plans.map(plan => plan.name));
      let number = current.plans.length + 1;
      while (names.has(`Kế hoạch ${number}`)) number++;
      return { ...current, plans: [...current.plans, { key: planKey, name: `Kế hoạch ${number}`, steps: [] }] };
    });
  }
  function stepChange(plan: PlanDraft, stepKey: string, change: (step: StepDraft) => StepDraft) {
    planChange(plan.key, current => ({ ...current, steps: current.steps.map(step => step.key === stepKey ? change(step) : step) }));
  }
  function moveStep(plan: PlanDraft, index: number, direction: -1 | 1) {
    setStepPages(current => ({ ...current, [plan.key]: Math.floor((index + direction) / PAGE_SIZE) }));
    planChange(plan.key, current => {
      const steps = [...current.steps];
      const other = index + direction;
      if (other < 0 || other >= steps.length) return current;
      [steps[index], steps[other]] = [steps[other], steps[index]];
      return { ...current, steps };
    });
  }
  function run(input = draft) {
    setError(""); setComparison(null);
    try { setComparison(simulateDraft(input)); }
    catch (failure) { setError(scenarioErrorMessage(failure)); }
  }
  function preset(value: Preset) {
    const input = scenarioPreset(value);
    setDraft(input); setProposalPage(0); setStepPages({}); setImportError(""); run(input);
  }
  function importJSON() {
    setImportError("");
    try { const input = importScenario(json); update(() => input); setProposalPage(0); setStepPages({}); }
    catch (failure) { setImportError(scenarioErrorMessage(failure)); }
  }

  return <div className="what-if-page">
    <header className="what-if-intro"><div><h1>What-if Budget Simulator</h1><p>Thử các kế hoạch giải ngân BUD giả định và so sánh tác động của thứ tự thực thi.</p></div><span className="what-if-local">Chỉ chạy trong trình duyệt</span></header>
    <p className="what-if-muted">Không dự đoán biểu quyết, quorum, ETA hoặc quyền thực thi thật. Nạp thêm chỉ là giả định, không mint hoặc chuyển BUD.</p>
    <div className="what-if-presets" aria-label="Kịch bản mẫu"><span>Kịch bản mẫu</span><button type="button" onClick={() => preset("order")}>1. Đảo thứ tự</button><button type="button" onClick={() => preset("retry")}>2. Nạp thêm và retry</button><button type="button" onClick={() => preset("shared")}>3. Shared Request ID</button></div>

    <section className="card what-if-card" aria-labelledby="what-if-initial-heading"><h2 id="what-if-initial-heading"><span className="what-if-section-number" aria-hidden="true">1</span>Điều kiện ban đầu</h2>
      <div className="what-if-grid">
        <div className="what-if-field"><label htmlFor="what-if-balance">Số dư ban đầu (BUD)</label><input id="what-if-balance" inputMode="decimal" type="text" value={draft.initialBalance} onChange={event => update(current => ({ ...current, initialBalance: event.target.value }))} /><small>Cho phép 0. Dùng dấu chấm, tối đa 18 chữ số thập phân.</small></div>
        <div className="what-if-field"><label htmlFor="what-if-treasury">Treasury address giả định</label><input id="what-if-treasury" spellCheck={false} value={draft.treasuryAddress} onChange={event => update(current => ({ ...current, treasuryAddress: event.target.value }))} /><GovernanceAddress address={draft.treasuryAddress} label="Treasury giả định" /></div>
      </div>
      <details className="what-if-advanced"><summary>Nâng cao · Request ID đã thanh toán ban đầu</summary><div className="what-if-field"><label htmlFor="what-if-paid">Initial paid Request IDs</label><textarea id="what-if-paid" rows={3} spellCheck={false} value={draft.initialPaidRequestIds} onChange={event => update(current => ({ ...current, initialPaidRequestIds: event.target.value }))} /><small>Mỗi dòng một bytes32, không trùng. Bytes32 zero hợp lệ. Đây là giả định tự nhập, không suy ra từ lịch sử API.</small></div></details>
      <details className="what-if-advanced"><summary>Nhập kịch bản JSON của SDK</summary><div className="what-if-field"><label htmlFor="what-if-json">TreasuryScenario JSON</label><textarea id="what-if-json" rows={5} spellCheck={false} value={json} onChange={event => setJSON(event.target.value)} /><small>initialBalance và amount là chuỗi nguyên base units, không phải số BUD. Nhập thành công thay bản nháp bằng một kế hoạch đã được SDK xác thực; không tự chạy.</small><button type="button" onClick={importJSON}>Nhập kịch bản</button>{importError && <p role="alert" className="what-if-error">{importError}</p>}</div></details>
    </section>

    <section className="card what-if-card" aria-labelledby="what-if-proposals-heading"><div className="what-if-section-heading"><h2 id="what-if-proposals-heading"><span className="what-if-section-number" aria-hidden="true">2</span>Đề xuất giả định</h2><button type="button" disabled={draft.proposals.length >= LIMITS.proposals} onClick={addProposal}>+ Thêm đề xuất</button></div>
      <p className="what-if-muted">Proposal ID là nhãn opaque phân biệt chữ hoa/thường, không phải Governor hash. Hai đề xuất được phép dùng chung Request ID.</p>
      <p id="what-if-eligibility-help" className="what-if-assumption">“Đủ điều kiện thực thi” là boolean giả định do bạn cung cấp, không phải quyền thực thi thực tế trên blockchain.</p>
      {draft.proposals.length === 0 && <p>Chưa có đề xuất. Kế hoạch chỉ nạp thêm hoặc không có bước vẫn hợp lệ.</p>}
      <PageControls page={proposalPage} count={draft.proposals.length} label="Đề xuất" onChange={setProposalPage} />
      <div className="what-if-proposal-list">{draft.proposals.slice(proposalPage * PAGE_SIZE, (proposalPage + 1) * PAGE_SIZE).map((proposal, position) => { const index = proposalPage * PAGE_SIZE + position; return <article className="what-if-proposal" key={proposal.key} aria-label={`Đề xuất ${index + 1}`}>
        <div className="what-if-proposal-fields">
          <div className="what-if-field"><label htmlFor={`proposal-${proposal.key}-id`}>Proposal ID · {index + 1}</label><input id={`proposal-${proposal.key}-id`} value={proposal.proposalId} onChange={event => proposalChange(proposal.key, { proposalId: event.target.value })} /><small>1–128 ký tự, không khoảng trắng đầu/cuối.</small></div>
          <div className="what-if-field"><label htmlFor={`proposal-${proposal.key}-recipient`}>Người nhận · {index + 1}</label><input id={`proposal-${proposal.key}-recipient`} spellCheck={false} value={proposal.recipient} onChange={event => proposalChange(proposal.key, { recipient: event.target.value })} /><GovernanceAddress address={proposal.recipient} label={`người nhận đề xuất ${index + 1}`} /></div>
          <div className="what-if-field"><label htmlFor={`proposal-${proposal.key}-amount`}>Số tiền (BUD) · {index + 1}</label><input id={`proposal-${proposal.key}-amount`} type="text" inputMode="decimal" value={proposal.amount} onChange={event => proposalChange(proposal.key, { amount: event.target.value })} /></div>
          <div className="what-if-field"><label htmlFor={`proposal-${proposal.key}-request`}>Request ID · {index + 1}</label><input id={`proposal-${proposal.key}-request`} spellCheck={false} value={proposal.requestId} onChange={event => proposalChange(proposal.key, { requestId: event.target.value })} /><GovernanceAddress address={proposal.requestId} label={`Request ID đề xuất ${index + 1}`} /></div>
        </div>
        <div className="what-if-row what-if-between"><label className="what-if-checkbox"><input type="checkbox" checked={proposal.executionAllowed} aria-describedby="what-if-eligibility-help" onChange={event => proposalChange(proposal.key, { executionAllowed: event.target.checked })} />Đủ điều kiện thực thi · {proposal.proposalId || `Đề xuất ${index + 1}`}</label><button type="button" className="what-if-danger" aria-label={`Xóa đề xuất ${index + 1}`} onClick={() => update(current => ({ ...current, proposals: current.proposals.filter(item => item.key !== proposal.key) }))}>Xóa đề xuất</button></div>
      </article>; })}</div><small className="what-if-muted">Đổi tên cập nhật tham chiếu bằng khóa nội bộ. Xóa đề xuất không tự xóa step: bạn phải sửa hoặc xóa tham chiếu đó. {draft.proposals.length}/{LIMITS.proposals} đề xuất; tối đa {PAGE_SIZE} ô sửa mỗi trang.</small>
    </section>

    <section className="card what-if-card" aria-labelledby="what-if-plans-heading"><div className="what-if-section-heading"><h2 id="what-if-plans-heading"><span className="what-if-section-number" aria-hidden="true">3</span>Kế hoạch thực thi</h2><button type="button" disabled={draft.plans.length >= LIMITS.comparisons} onClick={addPlan}>+ Thêm kế hoạch</button></div>
      <p className="what-if-muted">Kế hoạch đầu tiên là baseline. So sánh chỉ các bước bạn nhập; không tìm kế hoạch tối ưu, không tự sinh hoán vị hoặc retry.</p>
      {draft.plans.length === 0 && <p>Thêm ít nhất một kế hoạch để chạy mô phỏng.</p>}
      <div className="what-if-plans">{draft.plans.map((plan, planIndex) => { const stepPage = Math.min(stepPages[plan.key] ?? 0, lastPage(plan.steps.length)); return <article className="what-if-plan" key={plan.key} aria-label={`Kế hoạch ${planIndex + 1}`}>
        <div className="what-if-field"><label htmlFor={`plan-${plan.key}-name`}>Tên kế hoạch · {planIndex + 1}{planIndex === 0 && <span className="what-if-baseline">Baseline</span>}</label><input id={`plan-${plan.key}-name`} value={plan.name} onChange={event => planChange(plan.key, current => ({ ...current, name: event.target.value }))} /></div>
        <div className="what-if-row"><button type="button" className="what-if-danger" aria-label={`Xóa kế hoạch ${planIndex + 1}`} onClick={() => update(current => ({ ...current, plans: current.plans.filter(item => item.key !== plan.key) }))}>Xóa kế hoạch</button>{planIndex > 0 && <button type="button" onClick={() => update(current => ({ ...current, plans: [plan, ...current.plans.filter(item => item.key !== plan.key)] }))}>Đặt {plan.name || `kế hoạch ${planIndex + 1}`} làm baseline</button>}</div>
        <PageControls page={stepPage} count={plan.steps.length} label={`Bước · kế hoạch ${planIndex + 1}`} onChange={page => setStepPages(current => ({ ...current, [plan.key]: page }))} />
        <ol className="what-if-steps" start={stepPage * PAGE_SIZE + 1}>{plan.steps.slice(stepPage * PAGE_SIZE, (stepPage + 1) * PAGE_SIZE).map((step, position) => { const stepIndex = stepPage * PAGE_SIZE + position; return <li className="what-if-step" key={step.key}>
          <span className="what-if-step-number" aria-hidden="true">{stepIndex + 1}</span><div className="what-if-field"><label htmlFor={`step-${step.key}-value`}>{step.kind === "execute" ? "Thực thi proposal" : "Nạp thêm (BUD)"}</label>{step.kind === "execute" ? <ProposalSelect id={`step-${step.key}-value`} label={`bước ${stepIndex + 1} · kế hoạch ${planIndex + 1}`} proposals={draft.proposals} value={step.proposalKey} onChange={value => stepChange(plan, step.key, current => current.kind === "execute" ? { ...current, proposalKey: value } : current)} /> : <input id={`step-${step.key}-value`} type="text" inputMode="decimal" value={step.amount} onChange={event => stepChange(plan, step.key, current => current.kind === "top-up" ? { ...current, amount: event.target.value } : current)} />}</div>
          <div className="what-if-step-actions"><button type="button" disabled={stepIndex === 0} aria-label={`Di chuyển bước ${stepIndex + 1} lên trong kế hoạch ${planIndex + 1}`} onClick={() => moveStep(plan, stepIndex, -1)}>↑</button><button type="button" disabled={stepIndex === plan.steps.length - 1} aria-label={`Di chuyển bước ${stepIndex + 1} xuống trong kế hoạch ${planIndex + 1}`} onClick={() => moveStep(plan, stepIndex, 1)}>↓</button><button type="button" aria-label={`Xóa bước ${stepIndex + 1} trong kế hoạch ${planIndex + 1}`} onClick={() => planChange(plan.key, current => ({ ...current, steps: current.steps.filter(item => item.key !== step.key) }))}>×</button></div>
        </li>; })}</ol>
        {plan.steps.length === 0 && <p className="what-if-muted">Chưa có bước. Mô phỏng giữ nguyên số dư và đánh dấu proposal chưa được thử.</p>}
        <div className="what-if-row"><button type="button" disabled={plan.steps.length >= LIMITS.steps || draft.proposals.length === 0} onClick={() => addStep(plan, "execute")}>+ Bước thực thi</button><button type="button" disabled={plan.steps.length >= LIMITS.steps} onClick={() => addStep(plan, "top-up")}>+ Bước nạp thêm</button></div>
        <small className="what-if-muted">{plan.steps.length}/{LIMITS.steps} bước · Tối đa {PAGE_SIZE} bước mỗi trang. Retry phải là một bước execute được thêm rõ ràng.</small>
      </article>; })}</div>
      <div className="what-if-run"><button type="button" className="what-if-primary" onClick={() => run()}>Chạy mô phỏng</button><small>Tối đa {LIMITS.comparisons} kế hoạch. Từng kế hoạch bắt đầu độc lập từ cùng điều kiện ban đầu.</small></div>
      {error && <p className="what-if-error" role="alert">{error}</p>}
    </section>

    <section className="card what-if-card" aria-labelledby="what-if-results-heading"><h2 id="what-if-results-heading"><span className="what-if-section-number" aria-hidden="true">4</span>Kết quả mô phỏng</h2>{comparison ? <WhatIfResults comparison={comparison} /> : <p className="what-if-empty" role="status">Chưa có kết quả cho bản nháp hiện tại. Chọn kịch bản mẫu hoặc nhấn Chạy mô phỏng sau khi kiểm tra đầu vào.</p>}<p className="what-if-muted">Kết quả là hypothetical-budget-result/comparison của SDK, không phải receipt, giao dịch hoặc chứng cứ blockchain. SDK chuẩn hóa địa chỉ và Request ID trong kết quả; ô nhập thủ công vẫn giữ nguyên giá trị bạn nhập.</p></section>
  </div>;
}
