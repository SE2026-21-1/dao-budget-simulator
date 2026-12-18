import { describe, expect, it } from "vitest";
import specification from "../../../indexer/api/openapi.json";
import {
  apiEndpoints,
  apiSpecification,
  buildEndpointExamples,
  documentationConnection,
  referencedSchemas,
  type JsonObject,
} from "./apiDocumentation";

const paths = [
  "/api/health",
  "/api/summary",
  "/api/proposals",
  "/api/proposals/{id}",
  "/api/proposals/{id}/votes",
  "/api/treasury/transfers",
];

function sourceObject(value: unknown): JsonObject {
  const object = value as JsonObject;
  if (typeof object.$ref !== "string") return object;
  let target: unknown = specification;
  for (const key of object.$ref.slice(2).split("/")) target = (target as JsonObject)[key];
  return target as JsonObject;
}

function endpoint(path: string) {
  const result = apiEndpoints.find((item) => item.path === path);
  if (!result) throw new Error(`Missing endpoint: ${path}`);
  return result;
}

describe("specification-derived API documentation", () => {
  it("exports the complete authoritative specification and the six ordered GET endpoints", () => {
    expect(apiSpecification).toBe(specification);
    expect(apiSpecification).toEqual(specification);
    expect(apiEndpoints.map((item) => item.path)).toEqual(paths);
    expect(apiEndpoints).toHaveLength(Object.values(specification.paths).filter((item) => "get" in item).length);
    expect(apiEndpoints.map((item) => [item.group, item.title])).toEqual([
      ["Tổng quan hệ thống", "Trạng thái hệ thống"],
      ["Tổng quan hệ thống", "Dữ liệu tổng quan"],
      ["Đề xuất", "Danh sách đề xuất"],
      ["Đề xuất", "Chi tiết đề xuất"],
      ["Đề xuất", "Lịch sử bỏ phiếu"],
      ["Ngân quỹ", "Lịch sử giao dịch BUD"],
    ]);
    for (const item of apiEndpoints) {
      const operation = sourceObject((specification.paths as JsonObject)[item.path]).get as JsonObject;
      expect(item.method).toBe("GET");
      expect(item.operationId).toBe(operation.operationId);
      expect(item.description).toBe(operation.description);
      expect(item.parameters).toEqual((operation.parameters as unknown[]).map((reference) => {
        const parameter = sourceObject(reference);
        return {
          name: parameter.name,
          in: parameter.in,
          required: parameter.required === true,
          description: parameter.description,
          schema: sourceObject(parameter.schema),
        };
      }));
      expect(item.responses.map((response) => response.status)).toEqual(Object.keys(operation.responses as JsonObject));
      for (const response of item.responses) {
        const source = sourceObject((operation.responses as JsonObject)[response.status]);
        const media = (source.content as JsonObject)["application/json"] as JsonObject;
        expect(response.description).toBe(source.description);
        expect(response.schema).toBe(media.schema);
        expect(response.example).toBe(media.example);
      }
    }
  });

  it("keeps optional filters, snapshot pins, cursor requirements and path IDs from the specification", () => {
    const proposals = endpoint("/api/proposals");
    expect(proposals.parameters.map((parameter) => parameter.name)).toEqual([
      "chainId", "deploymentId", "asOfBlock", "asOfBlockHash", "state", "proposalId", "limit", "cursor",
    ]);
    expect(proposals.parameters.filter((parameter) => parameter.required).map((parameter) => parameter.name)).toEqual([
      "chainId", "deploymentId",
    ]);
    expect(proposals.parameters.find((parameter) => parameter.name === "cursor")?.schema).toEqual(
      specification.components.schemas.Cursor,
    );
    expect(proposals.parameters.find((parameter) => parameter.name === "asOfBlockHash")?.schema).toEqual(
      specification.components.schemas.Hash32,
    );
    expect(endpoint("/api/proposals/{id}").parameters.find((parameter) => parameter.name === "id")).toMatchObject({
      in: "path", required: true, schema: { type: "string" },
    });
    expect(endpoint("/api/health").parameters.map((parameter) => parameter.name)).toEqual(["chainId", "deploymentId"]);
  });

  it("collects transitive local schemas once without expanding or mutating the root", () => {
    const root = endpoint("/api/proposals/{id}").responses.find((response) => response.status === "200")!.schema;
    const before = JSON.stringify(root);
    const references = referencedSchemas(root);
    expect(references.map((reference) => reference.ref)).toContain("#/components/schemas/ProposalResponse");
    expect(references.map((reference) => reference.ref)).toContain("#/components/schemas/DecimalUint");
    expect(new Set(references.map((reference) => reference.ref)).size).toBe(references.length);
    for (const reference of references) {
      expect(reference.schema).toBe(sourceObject({ $ref: reference.ref }));
    }
    expect(JSON.stringify(root)).toBe(before);
    expect(root).toEqual({ $ref: "#/components/schemas/ProposalResponse" });
  });

  it("rejects external, missing, malformed and prototype references and terminates on cycles", () => {
    for (const ref of [
      "https://example.test/schema.json#/components/schemas/Error",
      "//example.test/schema.json", "#/components/schemas/Missing", "#/components/schemas/toString",
      "#/__proto__", "#/constructor/prototype", "#/components/schemas/%5f%5fproto%5f%5f",
      "#/components/schemas/~2", "#/components/schemas/%zz",
    ]) {
      expect(referencedSchemas({ $ref: ref })).toEqual([]);
    }
    expect(referencedSchemas(Object.create({ $ref: "#/components/schemas/Error" }))).toEqual([]);
    const cycle: JsonObject = { $ref: "#/components/schemas/Error" };
    cycle.self = cycle;
    cycle.duplicate = { $ref: "#/components/schemas/Error" };
    const references = referencedSchemas(cycle);
    expect(references.filter((reference) => reference.ref === "#/components/schemas/Error")).toHaveLength(1);
    expect(references.length).toBeLessThan(100);
    expect(referencedSchemas({ $ref: "#/components/schemas/%44ecimalUint" })).toEqual([
      { ref: "#/components/schemas/%44ecimalUint", schema: specification.components.schemas.DecimalUint },
    ]);
  });

  it("preserves error envelopes and the distinct health-unavailable envelope", () => {
    const proposals = endpoint("/api/proposals");
    for (const status of ["400", "403", "404", "409", "503"]) {
      const response = proposals.responses.find((item) => item.status === status)!;
      expect(referencedSchemas(response.schema).map((reference) => reference.ref)).toContain("#/components/schemas/Error");
    }
    expect(proposals.responses.find((item) => item.status === "503")?.example).toEqual(
      specification.components.responses.DataNotReady.content["application/json"].example,
    );
    expect(proposals.responses.find((item) => item.status === "403")?.example).toBeUndefined();
    const unavailable = endpoint("/api/health").responses.find((item) => item.status === "503")!;
    expect(unavailable.schema).toEqual({ $ref: "#/components/schemas/HealthUnavailable" });
    expect(unavailable.example).toEqual({
      context: null,
      data: { status: "unavailable", database: "down", indexer: "not_ready", publication: "not_ready" },
    });
  });

  it("preserves uint256 IDs, amounts, votes and timestamps as decimal strings", () => {
    const response = endpoint("/api/proposals/{id}").responses.find((item) => item.status === "200")!;
    const example = response.example as { context: { asOfTimestamp: string }; data: { proposalId: string; amount: string; votes: { for: string } } };
    expect(example.data.proposalId).toBe("113593197261888049700489308459435128251472700080815561645239523415114365959783");
    expect(example.data.amount).toBe("1000000000000000000");
    expect(example.data.votes.for).toBe("400000000000000000000");
    expect(typeof example.context.asOfTimestamp).toBe("string");
    expect(referencedSchemas(response.schema).find((reference) => reference.ref === "#/components/schemas/DecimalUint")?.schema).toEqual(
      specification.components.schemas.DecimalUint,
    );
    expect(specification.components.schemas.DecimalUint.type).toBe("string");
  });
});

describe("documentation connection and examples", () => {
  it.each(["/backend", "/backend/"])("uses the container runtime base %s for health examples", (base) => {
    const connection = documentationConnection(base, { chainId: 31337, deploymentId: "synthetic-local-v1" }, "http://localhost:8080");
    expect(connection).toMatchObject({ baseUrl: "/backend", swaggerUrl: null, invalidBase: false });
    const example = buildEndpointExamples(endpoint("/api/health"), connection);
    expect(example.url).toBe("/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1");
    expect(example.curl).toBe("curl -G 'http://localhost:8080/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1'");
  });

  it("keeps browser URLs relative while making relative-base cURL absolute and shell-safe", () => {
    const deploymentId = "tv2 docs / α?&'$(touch /tmp/f78-curl-injection);`whoami`";
    const connection = documentationConnection("/backend", { chainId: 31337, deploymentId }, "http://127.0.0.1:8080");
    const example = buildEndpointExamples(endpoint("/api/proposals"), connection);
    const query = new URLSearchParams({ chainId: "31337", deploymentId, limit: "20" }).toString();
    expect(example.url).toBe(`/backend/api/proposals?${query}`);
    const curlUrl = new URL(example.curl.match(/^curl -G '(.+)'$/)?.[1] ?? "");
    expect(curlUrl.origin).toBe("http://127.0.0.1:8080");
    expect(curlUrl.pathname).toBe("/backend/api/proposals");
    expect(curlUrl.searchParams.get("deploymentId")).toBe(deploymentId);
    expect(curlUrl.searchParams.get("chainId")).toBe("31337");
    expect(curlUrl.searchParams.get("limit")).toBe("20");
    expect(example.curl).not.toContain("$(touch");
    expect(example.curl).not.toContain("`whoami`");
  });

  it("documents a frontend-origin placeholder when a relative base has no validated origin", () => {
    const connection = documentationConnection("/backend", { chainId: 31337, deploymentId: "synthetic-local-v1" });
    const example = buildEndpointExamples(endpoint("/api/health"), connection);
    expect(connection.curlOrigin).toBeNull();
    expect(example.url).toBe("/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1");
    expect(example.curl).toBe("curl -G '<FRONTEND_ORIGIN>/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1'");
  });

  it("does not infer an unsupported Swagger route from an absolute container proxy base", () => {
    const connection = documentationConnection("https://example.test/backend", { chainId: 31337, deploymentId: "synthetic-local-v1" });
    expect(connection.swaggerUrl).toBeNull();
    expect(buildEndpointExamples(endpoint("/api/health"), connection).url)
      .toBe("https://example.test/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1");
  });

  it("uses only the configured API scope and preserves an absolute HTTP base path", () => {
    const connection = documentationConnection("https://api.example.test/indexer/v1///", {
      chainId: 8453, deploymentId: "production",
    });
    expect(connection).toMatchObject({
      baseUrl: "https://api.example.test/indexer/v1",
      swaggerUrl: "https://api.example.test/indexer/v1/docs/",
      scope: { chainId: "8453", deploymentId: "production" },
      invalidBase: false,
    });
    expect(connection.scopeLabel).not.toContain("QA07");
    const example = buildEndpointExamples(endpoint("/api/proposals"), connection);
    expect(example.url).toBe("https://api.example.test/indexer/v1/api/proposals?chainId=8453&deploymentId=production&limit=20");
    expect(example.curl).toBe(`curl -G '${example.url}'`);
    expect(documentationConnection("http://localhost:3000/", null).baseUrl).toBe("http://localhost:3000");
  });

  it("labels absent scope as the explicit OpenAPI QA07 example and uses placeholders without a base or proposal ID", () => {
    const connection = documentationConnection("", null);
    expect(connection).toMatchObject({
      baseUrl: null, swaggerUrl: null, invalidBase: false,
      scope: {
        chainId: specification.components.parameters.ChainId.example,
        deploymentId: specification.components.parameters.DeploymentId.example,
      },
    });
    expect(connection.scopeLabel).toContain("QA07");
    const example = buildEndpointExamples(endpoint("/api/proposals/{id}/votes"), connection);
    expect(example.url).toBe("/api/proposals/<PROPOSAL_ID>/votes?chainId=31337&deploymentId=qa07-e2e&limit=20");
    expect(example.curl).toBe(`curl -G '<API_BASE_URL>${example.url}'`);
    expect(example.url).not.toContain("113593197261888049700489308459435128251472700080815561645239523415114365959783");
    expect(buildEndpointExamples(endpoint("/api/summary"), connection).url).not.toContain("limit=");
  });

  it.each([
    "/relative", "//api.example.test", "https:api.example.test", "javascript:alert(1)", "file:///tmp/api",
    "https://user:secret@api.example.test", "https://@api.example.test", "https://api.example.test?token=secret",
    "https://api.example.test?", "https://api.example.test#secret", "https://api.example.test#",
    "https://api.example.test/\nsecret", "\thttps://api.example.test", "https://api.example.test/\u007f",
    "https://api.example.test\\secret", "not a URL",
  ])("rejects an unsafe API base without exposing it: %j", (base) => {
    const connection = documentationConnection(base, null);
    expect(connection.baseUrl).toBeNull();
    expect(connection.swaggerUrl).toBeNull();
    expect(connection.invalidBase).toBe(true);
    expect(JSON.stringify(connection)).not.toContain("secret");
    expect(buildEndpointExamples(endpoint("/api/health"), connection).url).toMatch(/^\/api\/health\?/);
  });

  it("encodes scope values and single-quotes shell-sensitive base paths without execution", () => {
    const deploymentId = "qa'&chainId=1 $(touch /tmp/nope);`whoami`";
    const connection = documentationConnection("https://api.example.test/team's/$(whoami)", { chainId: 31337, deploymentId });
    const example = buildEndpointExamples(endpoint("/api/proposals"), connection);
    const url = new URL(example.url);
    expect(url.searchParams.get("deploymentId")).toBe(deploymentId);
    expect(url.searchParams.getAll("chainId")).toEqual(["31337"]);
    expect([...url.searchParams.keys()]).toEqual(["chainId", "deploymentId", "limit"]);
    expect(example.url).toContain("deploymentId=qa%27%26chainId%3D1+");
    expect(example.curl).toBe(`curl -G '${example.url.replace(/'/g, "'\\''")}'`);
    expect(example.curl).toContain("team'\\''s");
  });

  it("derives pagination defaults only for supported query parameters", () => {
    const original = endpoint("/api/proposals");
    const connection = documentationConnection("https://api.example.test", null);
    const customized = {
      ...original,
      parameters: original.parameters.map((parameter) => parameter.name === "limit"
        ? { ...parameter, schema: { ...parameter.schema, default: 7 } }
        : parameter),
    };
    expect(new URL(buildEndpointExamples(customized, connection).url).searchParams.get("limit")).toBe("7");
    const detail = new URL(buildEndpointExamples(endpoint("/api/health"), connection).url);
    expect([...detail.searchParams.keys()]).toEqual(["chainId", "deploymentId"]);
    expect(detail.searchParams.has("asOfBlock")).toBe(false);
    expect(detail.searchParams.has("cursor")).toBe(false);
  });

  it.each([
    { chainId: 0, deploymentId: "live" },
    { chainId: Number.MAX_SAFE_INTEGER + 1, deploymentId: "live" },
    { chainId: 31337, deploymentId: " live " },
    { chainId: 31337, deploymentId: "live\nsecret" },
  ])("does not label an invalid scope as configured", (scope) => {
    const connection = documentationConnection("", scope);
    expect(connection.scope).toEqual({ chainId: "31337", deploymentId: "qa07-e2e" });
    expect(connection.scopeLabel).toContain("QA07");
  });
});

it.each(["%00", "%0A", "%1f", "%7F"])("rejects encoded API base controls: %s", (control) => {
  expect(documentationConnection(`https://api.example.test/${control}secret`, null)).toMatchObject({
    baseUrl: null, swaggerUrl: null, invalidBase: true,
  });
});
