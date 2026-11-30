// Chat with the Orchestrator (owner: Omar). Evidence chips open the record behind each number.
import { friendlyError } from "../api/errors";
import { useState } from "react";

import { api } from "../api/client";
import { useT } from "../i18n";
import type { ChatDamage, ChatResponse } from "../types/contracts";
import AnswerText from "./AnswerText";
import DamageCards from "./DamageCards";
import { localChat } from "./localAgent";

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

// "Prepare the damage report": the agent sends the findings to the conservation expert (it waits for approval).
const REPORT_EN = "Prepare the damage report for expert review";
const REPORT_AR = "جهّز تقرير التلف لمراجعة المختص";

export default function AgentChat({ buildingId, onZone, onAnswer }: { buildingId: string; onZone?: (zoneId: string) => void; onAnswer?: () => void }) {
  const { t, ar } = useT();
  const SUGGESTIONS = ar ? SUGGESTIONS_AR : SUGGESTIONS_EN;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [evidence, setEvidence] = useState<{ id: string; body: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  // the damage report as a PDF on the device (the PDF code loads only when it is needed)
  const savePdf = (damage: ChatDamage) => {
    if (pdfBusy) return;
    setPdfBusy(true);
    import("./reportPdf")
      .then((m) => m.downloadDamageReport(damage, { ar, buildingId, buildingName: buildingId === "B01" ? t("Qasr Salwa (B01)", "قصر سلوى (B01)") : buildingId }))
      .catch((err) => console.error("PDF failed", err))
      .finally(() => setPdfBusy(false));
  };

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setBusy(true);
    try {
      const response = await api.chat(text, buildingId);
      setMessages((m) => [...m, { role: "agent", text: response.answer, response }]);
    } catch {
      // the agents service is down: the built-in answer (chat/localAgent.ts)
      const response = localChat(text);
      setMessages((m) => [...m, { role: "agent", text: response.answer, response }]);
    } finally {
      onAnswer?.();
      setBusy(false);
    }
  };

  const openEvidence = async (id: string) => {
    try {
      setEvidence({ id, body: JSON.stringify(await api.evidence(id), null, 2) });
    } catch (err) {
      setEvidence({ id, body: friendlyError(err) });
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
        {messages.map((m, i) => {
          const damage = m.response?.damage;
          if (m.role === "user") return <div key={i} className="msg user"><div className="text" dir="auto">{m.text}</div></div>;
          const records = m.response?.evidence_ids ?? [];
          const calls = m.response?.tool_calls ?? [];
          return (
            <div key={i} className={`msg agent${damage ? " with-cards" : ""}`}>
              {damage ? (
                <>
                  <DamageCards
                    damage={damage}
                    onZone={onZone}
                    onEvidence={openEvidence}
                    reportSent={m.response?.needs_approval}
                    pdfBusy={pdfBusy}
                    onReport={() => {
                      send(ar ? REPORT_AR : REPORT_EN);
                      savePdf(damage);
                    }}
                    onPdf={() => savePdf(damage)}
                  />
                  <details className="fulltext">
                    <summary>{t("Full answer text", "النص الكامل للإجابة")}</summary>
                    <AnswerText text={m.text} onEvidence={openEvidence} />
                  </details>
                </>
              ) : (
                <AnswerText text={m.text} onEvidence={openEvidence} />
              )}
              {m.response && (m.response.needs_approval || records.length > 0 || calls.length > 0) && (
                <div className="meta">
                  {m.response.needs_approval && <span className="badge warn">{t("Waiting for expert approval", "بانتظار اعتماد المختص")}</span>}
                  {records.length > 0 && (
                    <details>
                      <summary>{t(`${records.length} records`, `${records.length} سجلات`)}</summary>
                      <div className="chips">
                        {records.map((id) => (
                          <button key={id} className="evidence" onClick={() => openEvidence(id)}>{id}</button>
                        ))}
                      </div>
                    </details>
                  )}
                  {calls.length > 0 && (
                    <details>
                      <summary>{t(`${calls.length} tool calls`, `${calls.length} استدعاء أدوات`)}</summary>
                      <div className="chips">
                        {calls.map((c, j) => <span key={j} className="tool-chip" dir="ltr">{c.name}</span>)}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </div>
          );
        })}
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
