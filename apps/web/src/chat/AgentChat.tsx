// Chat with the Orchestrator (owner: Omar). Evidence chips open the record behind each number.
import { useState } from "react";

import { api } from "../api/client";
import { useT } from "../i18n";
import type { ChatResponse } from "../types/contracts";
import AnswerText from "./AnswerText";

type Message = { role: "user" | "agent"; text: string; response?: ChatResponse };

// One per capability: damage by priority, Arabic treatment, one damage type, the expert report, sensor health, a
// what-if scenario.
const SUGGESTIONS_EN = [
  "What damage is on this wall, and what should we fix first?",
  "وش أخطر تلف في الجدار؟ ووش علاجه والمواد والأدوات؟",
  "How do we treat the salt at the wall base?",
  "Prepare the damage report for expert review",
  "Which sensors can we trust right now?",
  "What if we fix the drainage?",
];
// The agent answers in the language of the question, so the Arabic list asks in Arabic.
const SUGGESTIONS_AR = [
  "وش أخطر تلف في الجدار؟ ووش علاجه والمواد والأدوات؟",
  "وش التلف الموجود في هذا الجدار؟ ووش نصلح أول؟",
  "كيف نعالج الأملاح عند قاعدة الجدار؟",
  "جهّز تقرير التلف لمراجعة المختص",
  "أي الحساسات نقدر نثق فيها الحين؟",
  "وش يصير لو أصلحنا التصريف؟",
];

export default function AgentChat({ buildingId }: { buildingId: string }) {
  const { t, ar } = useT();
  const SUGGESTIONS = ar ? SUGGESTIONS_AR : SUGGESTIONS_EN;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [evidence, setEvidence] = useState<{ id: string; body: string } | null>(null);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setBusy(true);
    try {
      const response = await api.chat(text, buildingId);
      setMessages((m) => [...m, { role: "agent", text: response.answer, response }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "agent", text: `${t("Agent unreachable:", "الوكيل غير متاح:")} ${String(err)}` }]);
    } finally {
      setBusy(false);
    }
  };

  const openEvidence = async (id: string) => {
    try {
      setEvidence({ id, body: JSON.stringify(await api.evidence(id), null, 2) });
    } catch (err) {
      setEvidence({ id, body: String(err) });
    }
  };

  return (
    <div className="chat">
      <div className="messages">
        {messages.length === 0 && (
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} dir="auto" onClick={() => send(s)}>{s}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === "agent" ? <AnswerText text={m.text} onEvidence={openEvidence} /> : <div className="text" dir="auto">{m.text}</div>}
            {m.response && (
              <div className="meta">
                {m.response.needs_approval && <span className="badge warn">{t("Waiting for expert approval", "بانتظار اعتماد المختص")}</span>}
                {m.response.evidence_ids.map((id) => (
                  <button key={id} className="evidence" onClick={() => openEvidence(id)}>{id}</button>
                ))}
                {m.response.tool_calls.length > 0 && (
                  <details>
                    <summary>{m.response.tool_calls.length} {t("tool calls", "استدعاء أدوات")}</summary>
                    <ul>{m.response.tool_calls.map((c, j) => <li key={j}>{c.name}</li>)}</ul>
                  </details>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="msg agent muted">{t("Investigating...", "جاري التحقق...")}</div>}
      </div>
      {evidence && (
        <div className="evidence-view">
          <div className="panel-head">
            <strong>{evidence.id}</strong>
            <button onClick={() => setEvidence(null)}>{t("Close", "إغلاق")}</button>
          </div>
          <pre dir="ltr">{evidence.body}</pre>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("Ask the agent about B01 (Arabic or English)", "اسأل الوكيل عن B01 (بالعربي أو الإنجليزي)")} dir="auto" />
        <button type="submit" disabled={busy}>{t("Send", "إرسال")}</button>
      </form>
    </div>
  );
}
