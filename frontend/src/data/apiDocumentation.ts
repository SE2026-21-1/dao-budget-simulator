import specification from "../../../indexer/api/openapi.json";

export type JsonObject = Record<string, unknown>;

export interface ApiParameter {
  name: string;
  in: string;
  required: boolean;
  description: string;
  schema: JsonObject;
}

export interface ApiResponse {
  status: string;
  description: string;
  schema: unknown;
  example: unknown | undefined;
}

export interface ApiEndpoint {
  path: string;
  method: "GET";
  operationId: string;
  title: string;
  group: string;
  description: string;
  parameters: ApiParameter[];
  responses: ApiResponse[];
}

export interface DocumentationConnection {
  baseUrl: string | null;
  swaggerUrl: string | null;
  curlOrigin: string | null;
  scope: { chainId: string; deploymentId: string };
  scopeLabel: string;
  invalidBase: boolean;
}

export const apiSpecification = specification;

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    if (value.charCodeAt(index) < 32) return true;
  }
  return false;
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function localReference(ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  let pointer: string;
  try {
    pointer = decodeURIComponent(ref.slice(2));
  } catch {
    return undefined;
  }
  let value: unknown = apiSpecification;
  for (const encoded of pointer.split("/")) {
    if (/~(?![01])/.test(encoded)) return undefined;
    const key = encoded.replace(/~1/g, "/").replace(/~0/g, "~");
    if (["__proto__", "prototype", "constructor"].includes(key)) return undefined;
    if (typeof value !== "object" || value === null || !Object.hasOwn(value, key)) return undefined;
    value = (value as JsonObject)[key];
  }
  return value;
}

function resolvedObject(value: unknown): JsonObject {
  const visited = new Set<string>();
  while (isObject(value) && typeof value.$ref === "string") {
    if (visited.has(value.$ref)) throw new Error("Cyclic OpenAPI reference");
    visited.add(value.$ref);
    value = localReference(value.$ref);
  }
  if (!isObject(value)) throw new Error("Invalid OpenAPI object");
  return value;
}

const presentation = [
  { path: "/api/health", title: "Trạng thái hệ thống", group: "Tổng quan hệ thống" },
  { path: "/api/summary", title: "Dữ liệu tổng quan", group: "Tổng quan hệ thống" },
  { path: "/api/proposals", title: "Danh sách đề xuất", group: "Đề xuất" },
  { path: "/api/proposals/{id}", title: "Chi tiết đề xuất", group: "Đề xuất" },
  { path: "/api/proposals/{id}/votes", title: "Lịch sử bỏ phiếu", group: "Đề xuất" },
  { path: "/api/treasury/transfers", title: "Lịch sử giao dịch BUD", group: "Ngân quỹ" },
] as const;

export const apiEndpoints: ApiEndpoint[] = Object.entries(apiSpecification.paths).map(([path, item]) => {
  const operation = item.get;
  const display = presentation.find((entry) => entry.path === path);
  return {
    path,
    method: "GET" as const,
    operationId: operation.operationId,
    title: display?.title ?? operation.summary,
    group: display?.group ?? operation.tags[0],
    description: operation.description,
    parameters: operation.parameters.map((reference) => {
      const parameter = resolvedObject(reference);
      return {
        name: parameter.name as string,
        in: parameter.in as string,
        required: parameter.required === true,
        description: parameter.description as string,
        schema: resolvedObject(parameter.schema),
      };
    }),
    responses: Object.entries(operation.responses).map(([status, reference]) => {
      const response = resolvedObject(reference);
      const content = resolvedObject(response.content);
      const media = resolvedObject(content["application/json"]);
      return {
        status,
        description: response.description as string,
        schema: media.schema,
        example: media.example,
      };
    }),
  };
}).sort((left, right) => {
  const leftIndex = presentation.findIndex((entry) => entry.path === left.path);
  const rightIndex = presentation.findIndex((entry) => entry.path === right.path);
  return (leftIndex < 0 ? presentation.length : leftIndex) - (rightIndex < 0 ? presentation.length : rightIndex);
});

export function referencedSchemas(schema: unknown): { ref: string; schema: unknown }[] {
  const references: { ref: string; schema: unknown }[] = [];
  const visitedRefs = new Set<string>();
  const visitedObjects = new WeakSet<object>();
  const pending: unknown[] = [schema];
  // Bound arbitrary caller input as well as cyclic schema graphs.
  for (let index = 0; index < pending.length && index < 10_000; index += 1) {
    const value = pending[index];
    if (typeof value !== "object" || value === null || visitedObjects.has(value)) continue;
    visitedObjects.add(value);
    if (isObject(value) && Object.hasOwn(value, "$ref") && typeof value.$ref === "string" && !visitedRefs.has(value.$ref)) {
      visitedRefs.add(value.$ref);
      const target = localReference(value.$ref);
      if (target !== undefined) {
        references.push({ ref: value.$ref, schema: target });
        pending.push(target);
      }
    }
    for (const child of Object.values(value)) {
      if (typeof child === "object" && child !== null) pending.push(child);
    }
  }
  return references;
}

export function documentationConnection(
  base: string,
  scope: { chainId: number; deploymentId: string } | null,
  frontendOrigin = "",
): DocumentationConnection {
  let baseUrl: string | null = null;
  let invalidBase = false;
  if (base !== "") {
    try {
      const trimmed = base.trim();
      if (hasControlCharacters(base) || base.includes("\u007f")) throw new Error("Invalid API base URL");
      if (trimmed === "/backend" || trimmed === "/backend/") {
        baseUrl = "/backend";
      } else {
        if (
          /[\\?#]/.test(base)
          || /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(base)
          || !/^https?:\/\//i.test(trimmed)
          || /^https?:\/\/[^/]*@/i.test(trimmed)
        ) throw new Error("Invalid API base URL");
        const url = new URL(trimmed);
        if (url.username || url.password || !url.hostname) throw new Error("Invalid API base URL");
        baseUrl = url.href.replace(/\/+$/, "");
      }
    } catch {
      invalidBase = true;
    }
  }
  const configuredScope = scope !== null
    && Number.isSafeInteger(scope.chainId)
    && scope.chainId > 0
    && scope.deploymentId.length > 0
    && scope.deploymentId.length <= 128
    && scope.deploymentId.trim() === scope.deploymentId
    && !hasControlCharacters(scope.deploymentId);
  let curlOrigin: string | null = null;
  if (baseUrl === "/backend") {
    try {
      if (hasControlCharacters(frontendOrigin) || frontendOrigin.includes("\u007f")) throw new Error("Invalid frontend origin");
      const origin = new URL(frontendOrigin);
      if (
        !/^https?:$/i.test(origin.protocol) || !origin.hostname || origin.username || origin.password
        || origin.pathname !== "/" || origin.search || origin.hash
      ) throw new Error("Invalid frontend origin");
      curlOrigin = origin.origin;
    } catch {
      curlOrigin = null;
    }
  }
  return {
    baseUrl,
    swaggerUrl: baseUrl === null || baseUrl === "/backend" || new URL(baseUrl).pathname === "/backend"
      ? null : `${baseUrl}/docs/`,
    curlOrigin,
    scope: configuredScope
      ? { chainId: String(scope.chainId), deploymentId: scope.deploymentId }
      : {
        chainId: apiSpecification.components.parameters.ChainId.example,
        deploymentId: apiSpecification.components.parameters.DeploymentId.example,
      },
    scopeLabel: configuredScope ? "Cấu hình hiện tại" : "Ví dụ minh họa (OpenAPI)",
    invalidBase,
  };
}

export function buildEndpointExamples(
  endpoint: ApiEndpoint,
  connection: DocumentationConnection,
): { url: string; curl: string } {
  const query = new URLSearchParams();
  for (const parameter of endpoint.parameters) {
    if (parameter.in !== "query") continue;
    if (parameter.name === "chainId" || parameter.name === "deploymentId") {
      query.set(parameter.name, connection.scope[parameter.name]);
    } else if (parameter.name === "limit" && parameter.schema.default !== undefined) {
      query.set("limit", String(parameter.schema.default));
    }
  }
  const path = endpoint.path.replace(/\{id\}/g, "<PROPOSAL_ID>");
  const search = query.toString();
  const url = `${connection.baseUrl ?? ""}${path}${search ? `?${search}` : ""}`;
  const curlUrl = connection.baseUrl === null
    ? `<API_BASE_URL>${url}`
    : connection.baseUrl === "/backend"
      ? `${connection.curlOrigin ?? "<FRONTEND_ORIGIN>"}${url}`
      : url;
  return { url, curl: `curl -G '${curlUrl.replace(/'/g, "'\\''")}'` };
}
