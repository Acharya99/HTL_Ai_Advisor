"use client";

import { useState } from "react";
import { Check, Copy, Download, FileJson, Mail, PhoneCall, Printer, Send } from "lucide-react";
import { submitCallRequestApi, submitLeadApi } from "@/lib/api";

interface HandoffPanelProps {
  sessionId: string | null;
  pathway: string;
  requirement: Record<string, string>;
}

export function HandoffPanel({ sessionId, pathway, requirement }: HandoffPanelProps) {
  const [mode, setMode] = useState<"email" | "call">("email");

  // Lead / Email form state
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("India");
  const [preferredContact, setPreferredContact] = useState("Email");
  const [budgetRange, setBudgetRange] = useState("");
  const [timeline, setTimeline] = useState("");
  const [questionsText, setQuestionsText] = useState("");

  const [leadResult, setLeadResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Call request form state
  const [callTime, setCallTime] = useState("10:00 AM – 1:00 PM IST");
  const [callSummary, setCallSummary] = useState(requirement.problem_statement || "");
  const [callResult, setCallResult] = useState<any>(null);
  const [error, setError] = useState("");

  async function handleGenerateLead(sendEmailNow: boolean) {
    setError("");
    setSubmitting(true);
    try {
      const res = await submitLeadApi({
        session_id: sessionId,
        name,
        company,
        job_title: jobTitle,
        email,
        phone,
        city,
        country,
        preferred_contact_method: preferredContact,
        requirement_type: requirement.application || pathway,
        budget_range: budgetRange,
        timeline,
        customer_questions: questionsText
          .split("\n")
          .map((q) => q.trim())
          .filter(Boolean),
        send_email: sendEmailNow,
      });
      setLeadResult(res);
    } catch (e: any) {
      setError(e.message || "Failed to generate requirement handoff.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCallRequest(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError("Name, email, and phone number are required to request a call.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitCallRequestApi({
        session_id: sessionId,
        name,
        company,
        email,
        phone,
        country,
        preferred_time: callTime,
        requirement_summary: callSummary || requirement.problem_statement || "",
      });
      setCallResult(res);
    } catch (e: any) {
      setError(e.message || "Failed to submit call request.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyEmail() {
    if (!leadResult) return;
    navigator.clipboard.writeText(`Subject: ${leadResult.email_subject}\n\n${leadResult.email_body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadJson() {
    if (!leadResult) return;
    const blob = new Blob([JSON.stringify(leadResult.crm_json, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `htl-requirement-${leadResult.lead_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrintSummary() {
    window.print();
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-blue-900">
          Recommended Next Step — Human Validation
        </div>
        <p className="mt-1 text-xs leading-relaxed text-blue-950">
          Connect with HTL Co. India&apos;s technical/sales team for final product validation, compatibility checks, availability, and official quotation. Providing personal/commercial details is optional until you are ready to connect.
        </p>
      </div>

      {/* Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setMode("email")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition ${
            mode === "email" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          <span>Connect / Email HTL Sales</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("call")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition ${
            mode === "call" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <PhoneCall className="h-3.5 w-3.5" />
          <span>Request a Call</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
      )}

      {mode === "email" ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company / Institution"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Job Title / Designation"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Business Email"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone Number"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Country"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <input
              value={timeline}
              onChange={(e) => setTimeline(e.target.value)}
              placeholder="Target Timeline (optional)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={budgetRange}
              onChange={(e) => setBudgetRange(e.target.value)}
              placeholder="Budget Range (optional)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-medium text-slate-700">Preferred Contact:</span>
            {["Email", "Phone", "Video Call"].map((m) => (
              <label key={m} className="flex items-center gap-1 text-slate-600">
                <input
                  type="radio"
                  name="prefContact"
                  checked={preferredContact === m}
                  onChange={() => setPreferredContact(m)}
                />
                <span>{m}</span>
              </label>
            ))}
          </div>

          <textarea
            rows={2}
            value={questionsText}
            onChange={(e) => setQuestionsText(e.target.value)}
            placeholder="Specific questions for HTL's engineering/sales team (one per line, optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleGenerateLead(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Generate Structured Sales Email</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleGenerateLead(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Email Requirement to HTL</span>
            </button>
          </div>

          {leadResult && (
            <div className="mt-3 space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-emerald-900">
                  Routed to: {leadResult.routed_team} ({leadResult.routed_email})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{copied ? "Copied" : "Copy Email"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileJson className="h-3 w-3" />
                    <span>CRM JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintSummary}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3 w-3" />
                    <span>Save PDF / Print</span>
                  </button>
                  <a
                    href={`mailto:${leadResult.routed_email}?subject=${encodeURIComponent(leadResult.email_subject)}&body=${encodeURIComponent(leadResult.email_body)}`}
                    className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                  >
                    <Download className="h-3 w-3" />
                    <span>Open Mail Client</span>
                  </a>
                </div>
              </div>

              <div className="text-[11px] font-semibold text-slate-800">
                Subject: {leadResult.email_subject}
              </div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-700">
                {leadResult.email_body}
              </pre>
              <p className="text-[11px] text-slate-600">
                {leadResult.email_dispatched
                  ? "Email dispatched through configured backend mail integration."
                  : "Lead recorded in HTL Advisor database. Use 'Open Mail Client' or 'Copy Email' to send directly if SMTP/Resend is not configured."}
              </p>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleCallRequest} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Business Email *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone Number *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Country"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
            <input
              value={callTime}
              onChange={(e) => setCallTime(e.target.value)}
              placeholder="Preferred Time Window"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
          <textarea
            rows={3}
            value={callSummary}
            onChange={(e) => setCallSummary(e.target.value)}
            placeholder="Requirement summary for the HTL specialist..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>Submit Call Request</span>
          </button>

          {callResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div className="font-semibold">Routed Team: {callResult.routed_team}</div>
              <p className="mt-1">{callResult.confirmation_message}</p>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
