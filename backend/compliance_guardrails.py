import sqlite3
import json
import os
import re
from typing import List, Dict, Any, Optional
import database as db
import collaboration as collab

DB_FILE = os.path.join(os.path.dirname(__file__), "tickets.db")

def get_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

PII_PATTERNS = [
    {
        "type": "API_KEY",
        "label": "API Key / Secret Token",
        "severity": "Critical",
        "pattern": r"\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|Bearer\s+[A-Za-z0-9._-]{16,})\b",
        "mask": "[REDACTED_API_KEY]"
    },
    {
        "type": "CREDIT_CARD",
        "label": "Payment Card Number",
        "severity": "Critical",
        "pattern": r"\b(?:\d{4}[-\s]?){3}\d{4}\b",
        "mask": "[REDACTED_CARD]"
    },
    {
        "type": "SSN",
        "label": "Social Security Number",
        "severity": "Critical",
        "pattern": r"\b\d{3}-\d{2}-\d{4}\b",
        "mask": "[REDACTED_SSN]"
    },
    {
        "type": "EMAIL",
        "label": "Email Address",
        "severity": "Moderate",
        "pattern": r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
        "mask": "[REDACTED_EMAIL]"
    },
    {
        "type": "PHONE",
        "label": "Phone Number",
        "severity": "Moderate",
        "pattern": r"(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b",
        "mask": "[REDACTED_PHONE]"
    },
    {
        "type": "IP_ADDRESS",
        "label": "IPv4 Address",
        "severity": "Low",
        "pattern": r"\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b",
        "mask": "[REDACTED_IP]"
    }
]

def init_compliance_db():
    """Initialize compliance_scans table for PII/secret audit tracking."""
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS compliance_scans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ticket_id INTEGER UNIQUE NOT NULL,
                risk_level TEXT NOT NULL DEFAULT 'Clean',
                findings_count INTEGER NOT NULL DEFAULT 0,
                findings_json TEXT NOT NULL DEFAULT '[]',
                is_redacted INTEGER NOT NULL DEFAULT 0,
                scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                redacted_at TIMESTAMP,
                FOREIGN KEY (ticket_id) REFERENCES tickets (id) ON DELETE CASCADE
            )
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_compliance_risk ON compliance_scans(risk_level)")
        conn.commit()

def _mask_preview(raw: str) -> str:
    """Return a safely masked preview of a detected entity."""
    if len(raw) <= 6:
        return "***"
    return f"{raw[:3]}***{raw[-2:]}"

def scan_text_for_pii(text: str) -> Dict[str, Any]:
    """Scan arbitrary text for PII and leaked secrets, returning findings and redacted output."""
    if not text:
        return {
            "risk_level": "Clean",
            "findings_count": 0,
            "findings": [],
            "redacted_text": ""
        }

    redacted = text
    findings: List[Dict[str, Any]] = []
    highest_severity = "Clean"
    severity_rank = {"Clean": 0, "Low": 1, "Moderate": 2, "Critical": 3}

    for rule in PII_PATTERNS:
        matches = re.findall(rule["pattern"], redacted)
        if matches:
            unique_matches = list(dict.fromkeys(matches))
            for m in unique_matches:
                findings.append({
                    "type": rule["type"],
                    "label": rule["label"],
                    "severity": rule["severity"],
                    "preview": _mask_preview(m)
                })
            if severity_rank[rule["severity"]] > severity_rank[highest_severity]:
                highest_severity = rule["severity"]
            redacted = re.sub(rule["pattern"], rule["mask"], redacted)

    return {
        "risk_level": highest_severity,
        "findings_count": len(findings),
        "findings": findings,
        "redacted_text": redacted
    }

def scan_ticket(ticket_id: int) -> Dict[str, Any]:
    """Scan a ticket's body and draft response for PII/secrets and persist the scan record."""
    ticket = db.get_ticket_by_id(ticket_id)
    if not ticket:
        raise ValueError(f"Ticket #{ticket_id} not found.")

    combined = f"{ticket.get('ticket_text') or ''}\n{ticket.get('draft_response') or ''}"
    scan = scan_text_for_pii(combined)

    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT is_redacted FROM compliance_scans WHERE ticket_id = ?", (ticket_id,))
        existing = cursor.fetchone()
        was_redacted = existing["is_redacted"] if existing else 0
        if scan["findings_count"] > 0:
            was_redacted = 0

        cursor.execute("""
            INSERT INTO compliance_scans (ticket_id, risk_level, findings_count, findings_json, is_redacted, scanned_at)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(ticket_id) DO UPDATE SET
                risk_level = excluded.risk_level,
                findings_count = excluded.findings_count,
                findings_json = excluded.findings_json,
                is_redacted = excluded.is_redacted,
                scanned_at = CURRENT_TIMESTAMP
        """, (ticket_id, scan["risk_level"], scan["findings_count"], json.dumps(scan["findings"]), was_redacted))
        conn.commit()

    return {
        "ticket_id": ticket_id,
        "risk_level": scan["risk_level"],
        "findings_count": scan["findings_count"],
        "findings": scan["findings"],
        "is_redacted": bool(was_redacted)
    }

def redact_ticket_pii(ticket_id: int, actor_name: str = "Security Sentinel") -> Dict[str, Any]:
    """Mask all detected PII/secrets in ticket_text, draft_response, and message thread."""
    ticket = db.get_ticket_by_id(ticket_id)
    if not ticket:
        raise ValueError(f"Ticket #{ticket_id} not found.")

    body_scan = scan_text_for_pii(ticket.get("ticket_text") or "")
    draft_scan = scan_text_for_pii(ticket.get("draft_response") or "")
    total_masked = body_scan["findings_count"] + draft_scan["findings_count"]

    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE tickets
            SET ticket_text = ?, draft_response = ?
            WHERE id = ?
        """, (body_scan["redacted_text"], draft_scan["redacted_text"], ticket_id))

        # Redact messages in thread as well
        cursor.execute("SELECT id, message_text FROM ticket_messages WHERE ticket_id = ?", (ticket_id,))
        for msg in cursor.fetchall():
            m_scan = scan_text_for_pii(msg["message_text"] or "")
            if m_scan["findings_count"] > 0:
                cursor.execute(
                    "UPDATE ticket_messages SET message_text = ? WHERE id = ?",
                    (m_scan["redacted_text"], msg["id"])
                )

        cursor.execute("""
            INSERT INTO compliance_scans (ticket_id, risk_level, findings_count, findings_json, is_redacted, redacted_at)
            VALUES (?, 'Clean', 0, '[]', 1, CURRENT_TIMESTAMP)
            ON CONFLICT(ticket_id) DO UPDATE SET
                risk_level = 'Clean',
                findings_count = 0,
                findings_json = '[]',
                is_redacted = 1,
                redacted_at = CURRENT_TIMESTAMP
        """, (ticket_id,))
        conn.commit()

    collab.log_audit_event(
        ticket_id=ticket_id,
        action_type="PII_REDACTED",
        actor_name=actor_name,
        actor_role="Compliance Guardrail",
        details=f"Masked {total_masked} sensitive PII/secret entity(ies) across ticket and conversation thread."
    )

    return {
        "status": "sanitized",
        "ticket_id": ticket_id,
        "entities_masked": total_masked,
        "risk_level": "Clean"
    }

def get_compliance_summary() -> Dict[str, Any]:
    """Scan recent tickets and return portfolio-wide compliance metrics & flagged items."""
    tickets = db.get_all_tickets()
    scanned_items = []
    entity_breakdown: Dict[str, int] = {}
    critical_count = 0
    flagged_count = 0

    for t in tickets[:40]:
        res = scan_ticket(t["id"])
        if res["findings_count"] > 0:
            flagged_count += 1
            if res["risk_level"] == "Critical":
                critical_count += 1
            for f in res["findings"]:
                entity_breakdown[f["type"]] = entity_breakdown.get(f["type"], 0) + 1
            scanned_items.append({
                "ticket_id": t["id"],
                "summary": t.get("summary") or (t.get("ticket_text") or "")[:90],
                "category": t.get("category"),
                "status": t.get("status"),
                "risk_level": res["risk_level"],
                "findings_count": res["findings_count"],
                "findings": res["findings"]
            })

    total_scanned = min(len(tickets), 40)
    compliance_score = round(((total_scanned - flagged_count) / total_scanned) * 100) if total_scanned > 0 else 100

    return {
        "compliance_score": compliance_score,
        "total_scanned": total_scanned,
        "flagged_tickets_count": flagged_count,
        "critical_exposures": critical_count,
        "entity_breakdown": entity_breakdown,
        "flagged_tickets": scanned_items
    }
