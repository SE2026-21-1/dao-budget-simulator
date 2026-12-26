import { useEffect, useRef, useState } from "react";
import { apiBaseUrl, apiScope } from "../chain/config";
import { apiEndpoints, apiSpecification, buildEndpointExamples, documentationConnection, referencedSchemas, type ApiEndpoint, type DocumentationConnection } from "../data/apiDocumentation";

function CopyButton({ value, label }: { value: string; label: string }) {
  const request = useRef(0);
  const [feedback, setFeedback] = useState<{ value: string; message: string }>();
  useEffect(() => () => { request.current++; }, [value]);
  async function copy() {
    const current = ++request.current;
    setFeedback(undefined);
    try {
      await navigator.clipboard.writeText(value);
      if (current === request.current) setFeedback({ value, message: "Đã sao chép." });
    } catch {
      if (current === request.current) setFeedback({ value, message: "Không sao chép được. Hãy chọn nội dung và sao chép thủ công." });
    }
  }
  return <div className="api-docs-copy"><button type="button" className="button-secondary" aria-label={label} onClick={() => void copy()}>{label.startsWith("Sao chép cURL") ? "Sao chép cURL" : "Sao chép URL"}</button><span role="status" aria-live="polite">{feedback?.value === value ? feedback.message : ""}</span></div>;
}

function EndpointDetails({ endpoint, connection }: { endpoint: ApiEndpoint; connection: DocumentationConnection }) {
  const [status, setStatus] = useState("200");
  const response = endpoint.responses.find(item => item.status === status) ?? endpoint.responses[0];
  const examples = buildEndpointExamples(endpoint, connection);
  const schemas = referencedSchemas(response.schema);
  return <div className="api-docs-inside">
    <p>{endpoint.description}</p>
    <div><h3>Parameters</h3><div className="api-docs-tablewrap" role="region" aria-label={`Parameters ${endpoint.path}`} tabIndex={0}><table><thead><tr><th scope="col">Tên</th><th scope="col">Vị trí</th><th scope="col">Kiểu dữ liệu</th><th scope="col">Bắt buộc</th><th scope="col">Mô tả</th></tr></thead><tbody>{endpoint.parameters.map(parameter => <tr key={`${parameter.in}:${parameter.name}`}>
      <th scope="row"><code>{parameter.name}</code></th><td>{parameter.in}</td><td><code>{typeof parameter.schema.type === "string" ? parameter.schema.type : "$ref"}{Array.isArray(parameter.schema.enum) ? ` · ${parameter.schema.enum.join(" | ")}` : ""}</code><details className="api-docs-parameter-schema"><summary>Schema</summary><pre>{JSON.stringify(parameter.schema, null, 2)}</pre></details></td><td>{parameter.required ? "Có" : ["asOfBlock", "asOfBlockHash"].includes(parameter.name) ? "Theo cặp" : "Không"}</td><td>{parameter.description}</td>
    </tr>)}</tbody></table></div></div>
    <div><div className="api-docs-codehead"><h3>URL mẫu · {connection.scopeLabel}</h3><CopyButton value={examples.url} label={`Sao chép URL — ${endpoint.path}`} /></div><pre className="api-docs-url" tabIndex={0} aria-label={`URL mẫu ${endpoint.path}`}>{examples.url}</pre></div>
    <div><div className="api-docs-codehead"><h3>cURL mẫu · {connection.scopeLabel}</h3><CopyButton value={examples.curl} label={`Sao chép cURL — ${endpoint.path}`} /></div><pre className="api-docs-curl" tabIndex={0} aria-label={`cURL mẫu ${endpoint.path}`}>{examples.curl}</pre></div>
    {connection.baseUrl === "/backend" && <p className="api-docs-hint">URL mẫu phía trên là đường dẫn tương đối dùng trong trình duyệt; cURL dùng origin HTTP(S) hiện tại để chạy độc lập.</p>}
    {endpoint.path.includes("{id}") && <p className="api-docs-hint">Thay &lt;PROPOSAL_ID&gt; bằng Proposal ID thập phân uint256 hợp lệ lấy từ danh sách. Đây không phải ID của một đề xuất thật.</p>}
    {!connection.baseUrl && <p className="api-docs-hint">URL là đường dẫn tương đối. Thay placeholder API Base URL trong cURL trước khi sử dụng; trang không thực thi lệnh.</p>}
    <div className="api-docs-response-selector"><label htmlFor={`response-${endpoint.operationId}`}>HTTP response được tài liệu hóa</label><select id={`response-${endpoint.operationId}`} value={response.status} onChange={event => setStatus(event.target.value)}>{endpoint.responses.map(item => <option key={item.status} value={item.status}>HTTP {item.status}</option>)}</select></div>
    <p>{response.description}</p>
    <div><h3>Response schema · HTTP {response.status}</h3><pre className="api-docs-response-schema" tabIndex={0} aria-label={`Response schema ${endpoint.path} HTTP ${response.status}`}>{JSON.stringify(response.schema, null, 2)}</pre>
      {schemas.length > 0 && <div className="api-docs-schema-list"><h4>Schema tham chiếu</h4>{schemas.map(item => <details key={item.ref} className="api-docs-schema"><summary><code>{item.ref}</code></summary><pre tabIndex={0}>{JSON.stringify(item.schema, null, 2)}</pre></details>)}</div>}
    </div>
    <div><h3>Ví dụ response — OpenAPI</h3>{response.example !== undefined ? <pre className="api-docs-response-example" tabIndex={0} aria-label={`Ví dụ response ${endpoint.path} HTTP ${response.status}`}>{JSON.stringify(response.example, null, 2)}</pre> : <p className="api-docs-hint">Specification không cung cấp ví dụ response cho mã HTTP này.</p>}<p className="api-docs-hint">Ví dụ từ specification, không phải response vừa nhận từ API.</p></div>
    <div><h3>HTTP status codes</h3><div className="api-docs-codes">{endpoint.responses.map(item => <span key={item.status} className={`api-docs-code${item.status.startsWith("2") ? " api-docs-code--ok" : ""}`} title={item.description}>{item.status}</span>)}</div></div>
  </div>;
}

function EndpointCard({ endpoint, connection }: { endpoint: ApiEndpoint; connection: DocumentationConnection }) {
  const [open, setOpen] = useState(false);
  return <details className="api-docs-endpoint" data-path={endpoint.path} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span className="api-docs-method">{endpoint.method.toUpperCase()}</span><code className="api-docs-path">{endpoint.path}</code><span className="api-docs-description">{endpoint.title}</span><svg className="api-docs-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
    {open && <EndpointDetails endpoint={endpoint} connection={connection} />}
  </details>;
}

export default function ApiDocsPage() {
  const connection = documentationConnection(apiBaseUrl, apiScope, window.location.origin);
  const [downloadError, setDownloadError] = useState("");
  const downloads = useRef(new Map<string, number>());
  useEffect(() => () => {
    for (const [url, timer] of downloads.current) { window.clearTimeout(timer); URL.revokeObjectURL(url); }
    downloads.current.clear();
  }, []);
  function download() {
    setDownloadError("");
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      url = URL.createObjectURL(new Blob([JSON.stringify(apiSpecification, null, 2)], { type: "application/json;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "dao-budget-openapi.json";
      document.body.append(anchor);
      anchor.click();
      // Leave the URL alive while the browser starts the download; also revoke on unmount.
      const objectUrl = url;
      const timer = window.setTimeout(() => { URL.revokeObjectURL(objectUrl); downloads.current.delete(objectUrl); }, 1000);
      downloads.current.set(url, timer);
    } catch {
      if (url) URL.revokeObjectURL(url);
      setDownloadError("Không tải được JSON. Vui lòng thử lại bằng trình duyệt hỗ trợ tải tệp.");
    } finally {
      anchor?.remove();
    }
  }
  const groups = [...new Set(apiEndpoints.map(endpoint => endpoint.group))];
  return <div className="editorial-page-view api-docs-page">
    <div><h1>API Documentation</h1><p className="api-docs-subtitle">Tài liệu tích hợp và truy vấn dữ liệu DAO Budget Simulator.</p></div>
    <section className="api-docs-card" aria-label="Thông tin API"><h2><span className="api-docs-icon" aria-hidden="true">&lt;/&gt;</span>Thông tin API</h2>
      <div className="api-docs-metrics"><div><span>Tiêu chuẩn</span><strong>OpenAPI {apiSpecification.openapi}</strong></div><div><span>Endpoints</span><strong>{apiEndpoints.length} endpoints</strong></div><div><span>Quyền truy cập</span><strong>Chỉ đọc</strong></div><div><span>Kết nối ví</span><strong>Không yêu cầu</strong></div></div>
      <div className="api-docs-base"><div><span className="api-docs-muted">API Base URL</span><p><code>{connection.baseUrl ?? (connection.invalidBase ? "Cấu hình URL không hợp lệ" : "Chưa cấu hình")}</code></p></div><div className="api-docs-buttons">
        {connection.baseUrl && <CopyButton value={connection.baseUrl} label="Sao chép API Base URL" />}
        {connection.swaggerUrl ? <a className="button-primary" href={connection.swaggerUrl} target="_blank" rel="noopener noreferrer">Mở Swagger UI ↗</a> : <button type="button" className="button-primary" disabled>Mở Swagger UI ↗</button>}
        <button type="button" className="button-secondary" aria-label="Tải OpenAPI JSON đầy đủ" onClick={download}>↓ OpenAPI JSON</button>
      </div></div>
      <p className="api-docs-hint">{connection.baseUrl === "/backend" || connection.baseUrl?.endsWith("/backend")
        ? "Container proxy chỉ cung cấp /backend/api/; Swagger UI không được mở qua proxy này. Tài liệu và bản tải JSON vẫn dùng được."
        : "Swagger cần backend đang chạy. Cấu hình URL không xác nhận backend đang online; trang này không gửi request kiểm tra. Tài liệu và bản tải JSON vẫn dùng được ngoại tuyến."}</p>
      <p className="api-docs-hint">{connection.scopeLabel}: chainId={connection.scope.chainId}, deploymentId={connection.scope.deploymentId}. {!apiScope && "Đây chỉ là ví dụ, không phải deployment Sepolia thật."}</p>
      {downloadError && <p className="wallet-error" role="alert">{downloadError}</p>}
    </section>
    {groups.map(group => <section key={group} className="api-docs-card" aria-label={group}><h2>{group}</h2><div className="api-docs-group">{apiEndpoints.filter(endpoint => endpoint.group === group).map(endpoint => <EndpointCard key={endpoint.operationId} endpoint={endpoint} connection={connection} />)}</div></section>)}
    <section className="api-docs-card" aria-label="Lưu ý khi sử dụng"><h2>Lưu ý khi sử dụng</h2><div className="api-docs-guide"><div><h3>Deployment scope</h3><p>chainId và deploymentId là bắt buộc. Dùng đúng scope của deployment đã cấu hình; ví dụ trong tài liệu không phải cấu hình Sepolia thật.</p></div><div><h3>Snapshot và pagination</h3><p>Khi pin snapshot, gửi đồng thời asOfBlock và asOfBlockHash. Dùng nextCursor nguyên vẹn, giữ nguyên endpoint, scope, query và limit. Health không hỗ trợ pin snapshot hoặc cursor.</p></div><div><h3>Độ chính xác</h3><p>Dữ liệu on-chain dùng canonical decimal strings; timestamp dùng Unix seconds. Không chuyển uint256 thành JavaScript Number. Tài liệu chỉ đọc, không yêu cầu chữ ký ví.</p></div></div></section>
  </div>;
}
