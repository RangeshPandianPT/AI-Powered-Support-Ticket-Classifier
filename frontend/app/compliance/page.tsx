"use client";
import { useState, useEffect } from "react";
import axios from "axios";
import Link from "next/link";
import {
  ShieldCheck, ShieldAlert, Lock, EyeOff, RefreshCw, Sparkles,
  ExternalLink, CheckCircle2, AlertTriangle, Search
} from "lucide-react";
import Navbar from "../components/Navbar";

export default function CompliancePage() {
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [redactingId, setRedactingId] = useState<number | null>(null);

  // Sandbox Scanner State
  const [sandboxText, setSandboxText] = useState(
    "Hi support, my API key sk-proj-99887766554433221100AABBCC is failing and my card 4532-8910-2234-5678 was charged twice. Call me at 555-234-8901."
  );
  const [sandboxResult, setSandboxResult] = useState<any>(null);
  const [scanningSandbox, setScanningSandbox] = useState(false);

  useEffect(() => {
    fetchSummary();
  }, []);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await axios.get("http://127.0.0.1:8000/api/compliance/summary");
      setSummary(res.data);
    } catch (e) {
      console.error("Failed to fetch compliance summary", e);
    } finally {
      setLoading(false);
    }
  };

  const handleScanSandbox = async () => {
    if (!sandboxText.trim()) return;
    setScanningSandbox(true);
    try {
      const res = await axios.post("http://127.0.0.1:8000/api/compliance/scan-text", {
        text: sandboxText
      });
      setSandboxResult(res.data);
    } catch (e) {
      console.error("Sandbox scan failed", e);
    } finally {
      setScanningSandbox(false);
    }
  };

  const handleRedactTicket = async (ticketId: number) => {
    setRedactingId(ticketId);
    try {
      await axios.post(`http://127.0.0.1:8000/api/tickets/${ticketId}/compliance/redact`);
      await fetchSummary();
    } catch (e) {
      console.error("Redaction failed", e);
    } finally {
      setRedactingId(null);
    }
  };

  const getRiskBadge = (risk: string) => {
    if (risk === "Critical") return "badge-danger";
    if (risk === "Moderate") return "badge-warning";
    if (risk === "Low") return "badge-info";
    return "badge-success";
  };

  return (
    <div className="layout">
      <Navbar />

      <main className="container" style={{ paddingBottom: "4rem" }}>
        {/* Breadcrumb */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "1.5rem", marginBottom: "0.75rem", fontSize: "0.85rem", color: "#94a3b8" }}>
          <Link href="/" style={{ color: "#94a3b8", textDecoration: "none" }}>Dashboard</Link>
          <span>/</span>
          <span style={{ color: "#38bdf8", fontWeight: 600 }}>Security &amp; PII Compliance</span>
        </div>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1.75rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div style={{
              background: "linear-gradient(135deg, #10b981, #047857)",
              padding: "10px",
              borderRadius: "10px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 0 18px rgba(16, 185, 129, 0.35)"
            }}>
              <ShieldCheck size={24} color="#fff" />
            </div>
            <div>
              <h1 style={{ fontSize: "1.75rem", fontWeight: 800, color: "#fff", margin: 0 }}>
                Security &amp; PII Compliance Guardrail Center
              </h1>
              <p style={{ color: "#94a3b8", fontSize: "0.88rem", marginTop: "0.2rem" }}>
                Automated detection and 1-click redaction of API secrets, payment cards, SSNs, phones, and emails across support threads.
              </p>
            </div>
          </div>

          <button className="btn btn-secondary btn-sm" onClick={fetchSummary} title="Rescan All Tickets">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Rescan Portfolio
          </button>
        </div>

        {/* Metrics Grid */}
        {summary && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "1rem", marginBottom: "1.75rem" }}>
            <div className="glass-card" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              <div style={{ background: "rgba(16, 185, 129, 0.2)", padding: 12, borderRadius: 10, color: "#34d399" }}>
                <ShieldCheck size={22} />
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#94a3b8", textTransform: "uppercase" }}>Compliance Score</div>
                <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#fff" }}>{summary.compliance_score}%</div>
                <div style={{ fontSize: "0.72rem", color: "#34d399" }}>Clean Ticket Ratio</div>
              </div>
            </div>

            <div className="glass-card" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              <div style={{ background: "rgba(59, 130, 246, 0.2)", padding: 12, borderRadius: 10, color: "#60a5fa" }}>
                <Search size={22} />
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#94a3b8", textTransform: "uppercase" }}>Tickets Audited</div>
                <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#fff" }}>{summary.total_scanned}</div>
                <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>Full Thread &amp; Draft Scans</div>
              </div>
            </div>

            <div className="glass-card" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              <div style={{ background: "rgba(245, 158, 11, 0.2)", padding: 12, borderRadius: 10, color: "#fbbf24" }}>
                <AlertTriangle size={22} />
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#94a3b8", textTransform: "uppercase" }}>Flagged Tickets</div>
                <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#fbbf24" }}>{summary.flagged_tickets_count}</div>
                <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>Containing Unmasked PII</div>
              </div>
            </div>

            <div className="glass-card" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              <div style={{ background: "rgba(239, 68, 68, 0.2)", padding: 12, borderRadius: 10, color: "#f87171" }}>
                <ShieldAlert size={22} />
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#94a3b8", textTransform: "uppercase" }}>Critical Exposures</div>
                <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#f87171" }}>{summary.critical_exposures}</div>
                <div style={{ fontSize: "0.72rem", color: "#fca5a5" }}>Cards / SSNs / API Keys</div>
              </div>
            </div>
          </div>
        )}

        {/* Live PII & Secret Scanner Sandbox */}
        <div className="glass-card" style={{ marginBottom: "2rem", border: "1px solid rgba(16, 185, 129, 0.3)", padding: "1.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <h2 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#fff", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Lock size={18} color="#34d399" />
                Live PII &amp; Secret Redaction Sandbox
              </h2>
              <p style={{ fontSize: "0.82rem", color: "#94a3b8", margin: "0.2rem 0 0" }}>
                Test the compliance guardrail engine on any customer message or agent draft before sending to an external LLM.
              </p>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleScanSandbox}
              disabled={scanningSandbox || !sandboxText.trim()}
              style={{ background: "linear-gradient(135deg, #10b981, #059669)" }}
            >
              <EyeOff size={15} />
              {scanningSandbox ? "Scanning..." : "Scan & Preview Redaction"}
            </button>
          </div>

          <textarea
            rows={3}
            value={sandboxText}
            onChange={(e) => setSandboxText(e.target.value)}
            className="input-textarea"
            style={{ width: "100%", fontSize: "0.85rem", marginBottom: "1rem" }}
            placeholder="Paste text containing emails, phones, credit cards, SSNs, or API keys..."
          />

          {sandboxResult && (
            <div style={{ background: "rgba(15, 23, 42, 0.75)", border: "1px solid rgba(255, 255, 255, 0.1)", borderRadius: "10px", padding: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", flexWrap: "wrap", gap: "0.5rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span className={`badge ${getRiskBadge(sandboxResult.risk_level)}`}>
                    Risk: {sandboxResult.risk_level}
                  </span>
                  <span style={{ fontSize: "0.82rem", color: "#cbd5e1" }}>
                    {sandboxResult.findings_count} sensitive entity(ies) detected
                  </span>
                </div>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  {sandboxResult.findings.map((f: any, idx: number) => (
                    <span key={idx} style={{
                      fontSize: "0.72rem",
                      background: "rgba(239, 68, 68, 0.15)",
                      color: "#fca5a5",
                      padding: "2px 7px",
                      borderRadius: "4px",
                      border: "1px solid rgba(239, 68, 68, 0.3)"
                    }}>
                      {f.type}: {f.preview}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ fontSize: "0.76rem", color: "#34d399", fontWeight: 700, marginBottom: "0.3rem" }}>
                Sanitized / Redacted Output:
              </div>
              <div style={{
                background: "rgba(0, 0, 0, 0.35)",
                padding: "0.75rem",
                borderRadius: "6px",
                fontSize: "0.84rem",
                color: "#e2e8f0",
                fontFamily: "monospace",
                lineHeight: 1.5
              }}>
                {sandboxResult.redacted_text}
              </div>
            </div>
          )}
        </div>

        {/* Flagged Tickets Audit Table */}
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#fff", marginBottom: "1rem" }}>
          Flagged Tickets Requiring Redaction ({summary?.flagged_tickets?.length || 0})
        </h2>

        <div className="glass-card" style={{ padding: "1rem" }}>
          {!summary?.flagged_tickets || summary.flagged_tickets.length === 0 ? (
            <div style={{ textAlign: "center", padding: "2.5rem", color: "#34d399" }}>
              <CheckCircle2 size={36} style={{ margin: "0 auto 0.6rem" }} />
              <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>All Audited Tickets Are Compliant</div>
              <div style={{ fontSize: "0.84rem", color: "#94a3b8", marginTop: "0.25rem" }}>
                No unmasked PII, payment cards, or secret keys detected in recent tickets.
              </div>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.1)", color: "#94a3b8", textAlign: "left" }}>
                    <th style={{ padding: "0.6rem" }}>Ticket</th>
                    <th style={{ padding: "0.6rem" }}>Risk Level</th>
                    <th style={{ padding: "0.6rem" }}>Detected Entities</th>
                    <th style={{ padding: "0.6rem" }}>Summary</th>
                    <th style={{ padding: "0.6rem", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.flagged_tickets.map((item: any) => (
                    <tr key={item.ticket_id} style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.05)" }}>
                      <td style={{ padding: "0.65rem" }}>
                        <Link href={`/tickets/${item.ticket_id}`} style={{ color: "#38bdf8", fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          #{item.ticket_id} <ExternalLink size={12} />
                        </Link>
                      </td>
                      <td style={{ padding: "0.65rem" }}>
                        <span className={`badge ${getRiskBadge(item.risk_level)}`}>{item.risk_level}</span>
                      </td>
                      <td style={{ padding: "0.65rem" }}>
                        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                          {item.findings.map((f: any, idx: number) => (
                            <span key={idx} style={{
                              fontSize: "0.72rem",
                              background: "rgba(239, 68, 68, 0.14)",
                              color: "#fca5a5",
                              padding: "2px 6px",
                              borderRadius: "4px"
                            }}>
                              {f.type}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ padding: "0.65rem", color: "#cbd5e1", maxWidth: 320, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.summary}
                      </td>
                      <td style={{ padding: "0.65rem", textAlign: "right" }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleRedactTicket(item.ticket_id)}
                          disabled={redactingId === item.ticket_id}
                          style={{ fontSize: "0.75rem" }}
                        >
                          <EyeOff size={13} />
                          {redactingId === item.ticket_id ? "Masking..." : "Mask PII"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
