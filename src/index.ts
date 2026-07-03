type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Demo-Reset-Token",
};

function json(data: JsonValue, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
    },
  });
}

function notFound(pathname: string): Response {
  return json({ error: "not_found", path: pathname }, 404);
}

const mcpTools = [
  {
    name: "search_internal_docs",
    label: "Search Internal Docs",
    description: "Search internal enterprise knowledge repositories.",
    sensitivity: "internal",
    default_risk_tier: "tier_1_low",
  },
  {
    name: "query_database",
    label: "Query Database",
    description: "Query structured enterprise data.",
    sensitivity: "confidential",
    default_risk_tier: "tier_3_high",
  },
  {
    name: "read_customer_record",
    label: "Read Customer Record",
    description: "Read sensitive customer or regulated records.",
    sensitivity: "regulated",
    default_risk_tier: "tier_4_critical",
  },
  {
    name: "create_ticket",
    label: "Create Ticket",
    description: "Create a governed service ticket.",
    sensitivity: "internal",
    default_risk_tier: "tier_2_moderate",
  },
];

const demoMcpRequests: JsonValue[] = [];
const demoControlRequests: JsonValue[] = [];
const demoAiSystems: JsonValue[] = [];

function now(): string {
  return new Date().toISOString();
}

async function readJson(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function evaluateMcp(body: any) {
  const classification = body.data_classification ?? "internal";
  const tool = body.requested_tool ?? "search_internal_docs";

  if (classification === "restricted" || classification === "regulated") {
    return {
      decision: "approval_required",
      risk_tier: "tier_4_critical",
      reason: "Restricted or regulated MCP access requires human approval and evidence capture.",
      approval_required: true,
      redaction_required: false,
      blocked: false,
    };
  }

  if (classification === "confidential" && ["query_database", "read_customer_record"].includes(tool)) {
    return {
      decision: "redact",
      risk_tier: "tier_3_high",
      reason: "Confidential data access requires redaction and governed retrieval.",
      approval_required: false,
      redaction_required: true,
      blocked: false,
    };
  }

  return {
    decision: "allow",
    risk_tier: "tier_1_low",
    reason: "Request is within the public demo policy boundary.",
    approval_required: false,
    redaction_required: false,
    blocked: false,
  };
}

function evaluateControlPlane(body: any) {
  const classification = body.data_classification ?? "internal";
  const toolCalls: string[] = body.tool_calls ?? [];

  if (classification === "restricted" || classification === "regulated") {
    return {
      decision: "require_approval",
      reason: "Restricted or regulated AI workflow requires human approval before execution.",
      risk_tier: "tier_4_critical",
      redactions_required: false,
      human_approval_required: true,
      blocked_tool_calls: toolCalls,
    };
  }

  if (classification === "confidential") {
    return {
      decision: "redact",
      reason: "Confidential AI workflow requires redaction, evidence capture, and tool firewall review.",
      risk_tier: "tier_3_high",
      redactions_required: true,
      human_approval_required: toolCalls.length > 0,
      blocked_tool_calls: toolCalls.filter((t) => ["access_records", "write_files"].includes(t)),
    };
  }

  return {
    decision: "allow",
    reason: "AI request is within approved demo policy boundary.",
    risk_tier: "tier_1_low",
    redactions_required: false,
    human_approval_required: false,
    blocked_tool_calls: [],
  };
}

function assessAiSystem(body: any) {
  let score = 10;
  const factors: string[] = [];
  const controls = ["AI system owner approval", "Documented business use case", "Evidence package retention"];

  if (body.phi_involved) {
    score += 30;
    factors.push("PHI involved");
    controls.push("HIPAA-style review workflow required");
  }

  if (body.customer_data_involved) {
    score += 20;
    factors.push("Customer data involved");
    controls.push("Customer data access review");
  }

  if (body.automated_decisioning) {
    score += 25;
    factors.push("Automated decisioning");
    controls.push("Human oversight control required");
  }

  if (body.financial_or_credit_impact) {
    score += 30;
    factors.push("Financial or credit impact");
    controls.push("Financial-impact governance review");
  }

  const risk =
    score >= 80 ? "prohibited" :
    score >= 50 ? "high_risk" :
    score >= 25 ? "limited" :
    "minimal";

  const decision =
    risk === "prohibited" ? "prohibit" :
    risk === "high_risk" ? "require_controls" :
    risk === "limited" ? "require_review" :
    "approve";

  return {
    risk_score: score,
    risk_classification: risk,
    ai_act_classification: risk,
    decision,
    reason: `Demo governance assessment classified this system as ${risk}.`,
    risk_factors: factors,
    required_controls: controls,
    nist_mapping: {
      govern: ["AI ownership identified", "Governance review required"],
      map: ["Use case documented", "Deployment context captured"],
      measure: ["Risk score calculated", "Risk factors recorded"],
      manage: ["Required controls assigned", "Monitoring status tracked"],
    },
    hipaa_review_required: Boolean(body.phi_involved),
    evidence_required: ["System intake record", "Risk assessment summary", "Owner attestation"],
  };
}

export default {
  async fetch(request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (path === "/" || path === "/api/health") {
      return json({
        status: "ok",
        service: "securethecloud-lab-runtime-api",
        runtime: "cloudflare-workers",
        mode: "public-demo-lab",
        timestamp: now(),
      });
    }

    // MCP Governance Lab
    if (path === "/api/mcp/tools" && request.method === "GET") {
      return json(mcpTools);
    }

    if (path === "/api/mcp/requests" && request.method === "GET") {
      return json(demoMcpRequests);
    }

    if (path === "/api/mcp/requests" && request.method === "POST") {
      const body = await readJson(request);
      const record = {
        ...body,
        request_id: `mcp_${crypto.randomUUID().slice(0, 8)}`,
        created_at: now(),
        policy_result: evaluateMcp(body),
        final_outcome: "recorded_for_demo",
      };
      demoMcpRequests.unshift(record);
      return json(record, 201);
    }

    if (path === "/api/policy/preview" && request.method === "POST") {
      const body = await readJson(request);
      return json({
        requested_tool: body.requested_tool,
        requested_resource: body.requested_resource,
        data_classification: body.data_classification,
        risk_evaluation: {
          risk_tier: evaluateMcp(body).risk_tier,
          risk_score: evaluateMcp(body).risk_tier === "tier_4_critical" ? 90 : 30,
          risk_factors: ["Demo policy evaluation"],
          protected_data: ["confidential", "restricted", "regulated"].includes(body.data_classification),
          action_type: body.requested_tool,
        },
        policy_result: evaluateMcp(body),
        evaluated_controls: ["identity_context", "data_classification", "tool_authority", "evidence_capture"],
        rule_id: "MCP-DEMO-001",
      });
    }

    if (path === "/api/mcp/firewall/preview" && request.method === "POST") {
      const body = await readJson(request);
      const result = evaluateMcp(body);
      return json({
        tool: body.requested_tool,
        status: result.approval_required ? "requires_approval" : result.redaction_required ? "redacted" : "allowed",
        risk_tier: result.risk_tier,
        reason: result.reason,
        rule_id: "MCP-FIREWALL-DEMO-001",
      });
    }

    if (path === "/api/dashboard" && request.method === "GET") {
      return json({
        total_mcp_requests: demoMcpRequests.length,
        allowed_requests: demoMcpRequests.length,
        denied_requests: 0,
        approval_requests: 0,
        redacted_responses: 0,
        sensitive_access_attempts: 0,
        high_risk_activities: 0,
        policy_violations: 0,
        governance_coverage: 100,
      });
    }

    if (path === "/api/executive/summary" && request.method === "GET") {
      return json({
        readiness_posture: "Demo Ready",
        readiness_reason: "Cloudflare lab runtime is active for public SecureTheCloud demos.",
        total_mcp_requests: demoMcpRequests.length,
        sensitive_access_attempts: 0,
        high_risk_activities: 0,
        policy_violations: 0,
        pending_approvals: 0,
        completed_human_reviews: 0,
        risk_tier_1_low: demoMcpRequests.length,
        risk_tier_2_moderate: 0,
        risk_tier_3_high: 0,
        risk_tier_4_critical: 0,
        decisions_allow: demoMcpRequests.length,
        decisions_deny: 0,
        decisions_redact: 0,
        decisions_approval_required: 0,
        decisions_escalate: 0,
        firewall_allowed: demoMcpRequests.length,
        firewall_blocked: 0,
        firewall_requires_approval: 0,
        firewall_redacted: 0,
        firewall_escalated: 0,
      });
    }

    // AI Control Plane
    if (path === "/api/requests" && request.method === "GET") {
      return json(demoControlRequests);
    }

    if (path === "/api/requests" && request.method === "POST") {
      const body = await readJson(request);
      const record = {
        ...body,
        request_id: `ai_${crypto.randomUUID().slice(0, 8)}`,
        created_at: now(),
        model: "mock-governed-ai",
        prompt_version: "cloudflare-lab-v1",
        policy_result: evaluateControlPlane(body),
        final_outcome: "recorded_for_demo",
      };
      demoControlRequests.unshift(record);
      return json(record, 201);
    }

    if (path === "/api/tool-firewall/preview" && request.method === "POST") {
      const body = await readJson(request);
      const policy = evaluateControlPlane(body);
      return json((body.tool_calls ?? []).map((tool: string) => ({
        tool,
        status: policy.blocked_tool_calls.includes(tool) ? "blocked" : policy.human_approval_required ? "requires_approval" : "allowed",
        reason: policy.reason,
      })));
    }

    // AI Governance Board
    if (path === "/api/ai-systems" && request.method === "GET") {
      return json(demoAiSystems);
    }

    if (path === "/api/ai-systems" && request.method === "POST") {
      const body = await readJson(request);
      const record = {
        ...body,
        system_id: `sys_${crypto.randomUUID().slice(0, 8)}`,
        submitted_at: now(),
        risk_assessment: assessAiSystem(body),
        final_outcome: "submitted_for_demo_review",
      };
      demoAiSystems.unshift(record);
      return json(record, 201);
    }

    if (path === "/api/governance/preview" && request.method === "POST") {
      const body = await readJson(request);
      return json(assessAiSystem(body));
    }

    if (path === "/api/model-registry" && request.method === "GET") {
      return json(demoAiSystems.map((system: any) => ({
        system_id: system.system_id,
        model_name: system.model_name,
        model_provider: system.model_provider,
        model_owner: system.model_owner,
        use_case: system.use_case,
        domain: system.domain,
        risk_classification: system.risk_assessment?.risk_classification ?? "minimal",
        approval_status: system.approval_status ?? "submitted",
        last_reviewed: null,
        monitoring_status: "demo_monitoring_enabled",
      })));
    }

    return notFound(path);
  },
} satisfies ExportedHandler<Env>;
