"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  ExternalLink,
  HelpCircle,
  Layers,
  RefreshCw,
  Send,
  ThumbsDown,
  ThumbsUp,
  Wrench,
} from "lucide-react";
import { compareProductsApi, sendChat, submitFeedbackApi } from "@/lib/api";
import { ChatResponse, ProductRecord } from "@/lib/types";
import { ProductCard } from "@/components/ProductCard";
import { HandoffPanel } from "@/components/HandoffPanel";
import { ProductDetailModal } from "@/components/ProductDetailModal";

const QUICK_STARTS = [
  {
    id: "hardware",
    title: "Hardware & Equipment",
    subtitle: "I need a machine/equipment",
    icon: Wrench,
    prompt: "I need a machine/equipment for semiconductor or advanced manufacturing.",
  },
  {
    id: "semiconductor",
    title: "Semiconductor",
    subtitle: "I have a semiconductor process requirement",
    icon: Cpu,
    prompt: "I have a semiconductor process requirement.",
  },
  {
    id: "software",
    title: "Software & AI",
    subtitle: "I need software, AI or automation",
    icon: Code2,
    prompt: "We need software, AI or automation for our equipment or manufacturing process.",
  },
  {
    id: "integration",
    title: "Integration",
    subtitle: "I need to integrate equipment/software",
    icon: Layers,
    prompt: "I need to integrate semiconductor equipment with software, SECS/GEM or supervisory systems.",
  },
  {
    id: "consulting",
    title: "Consulting",
    subtitle: "I need technical/strategy consulting",
    icon: Compass,
    prompt: "I need technical or strategy consulting for a semiconductor or manufacturing initiative.",
  },
  {
    id: "not_sure",
    title: "Not Sure",
    subtitle: "I have a problem but don't know what solution I need",
    icon: HelpCircle,
    prompt: "I have a technical problem but I am not sure what solution I need.",
  },
];

type RightTab = "solutions" | "requirement" | "handoff";

export default function AdvisorHomePage() {
  const [chatState, setChatState] = useState<ChatResponse | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<RightTab>("solutions");
  const [selectedCompare, setSelectedCompare] = useState<string[]>([]);
  const [customCompare, setCustomCompare] = useState<any>(null);
  const [modalProduct, setModalProduct] = useState<ProductRecord | null>(null);

  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, "yes" | "no" | "submitted">>({});
  const [missingReason, setMissingReason] = useState("Need more technical information");

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatState?.messages.length]);

  async function handleSend(text: string, quickStartPathway?: string | null) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setError("");
    setLoading(true);
    setInput("");
    try {
      const res = await sendChat(trimmed, chatState?.session_id || null, quickStartPathway);
      setChatState(res);

      if (res.comparison_table) {
        setCustomCompare(res.comparison_table);
        setActiveTab("solutions");
      } else if (res.stage === "handoff") {
        setActiveTab("handoff");
      } else if (
        res.recommendations.length > 0 ||
        res.consulting_brief ||
        res.software_architecture ||
        res.no_match
      ) {
        setActiveTab("solutions");
      } else {
        setActiveTab("requirement");
      }
    } catch (e: any) {
      setError(e.message || "Unable to reach the HTL AI Solution Advisor backend.");
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setChatState(null);
    setSelectedCompare([]);
    setCustomCompare(null);
    setFeedbackGiven({});
    setError("");
    setActiveTab("solutions");
  }

  function toggleCompare(pid: string) {
    setSelectedCompare((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : prev.length < 3 ? [...prev, pid] : prev
    );
  }

  async function runCompareSelected() {
    if (selectedCompare.length < 2) return;
    const res = await compareProductsApi(selectedCompare);
    setCustomCompare(res);
    setActiveTab("solutions");
  }

  async function handleFeedback(messageId: string, helpful: boolean, reason = "") {
    if (!chatState) return;
    await submitFeedbackApi({
      session_id: chatState.session_id,
      message_id: messageId,
      helpful,
      missing_reason: reason,
    });
    setFeedbackGiven((prev) => ({
      ...prev,
      [messageId]: helpful ? "submitted" : reason ? "submitted" : "no",
    }));
  }

  // --- CLEAN HTL-BRANDED LANDING SCREEN ---
  if (!chatState) {
    return (
      <div>
        {/* Deep Navy Corporate Hero matching htlco.co.in */}
        <section className="bg-[#0D1427] px-4 py-14 text-white sm:px-6 lg:py-20">
          <div className="mx-auto max-w-4xl text-center">
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
              How can HTL help you?
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Tell us what you are trying to build, manufacture, inspect, automate or improve. Our AI Solution Advisor will help structure your requirement and identify relevant HTL technologies.
            </p>

            {/* Clean Free-form Search / Requirement Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="mx-auto mt-8 flex max-w-2xl items-center gap-2 rounded-xl bg-white p-2 shadow-lg"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe your requirement..."
                className="flex-1 bg-transparent px-3 py-2.5 text-sm text-[#191919] placeholder-[#878991] focus:outline-none sm:text-base"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#3970FF] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#295be0] disabled:opacity-40"
              >
                <span>{loading ? "Analyzing..." : "Ask Advisor"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {error && (
              <div className="mx-auto mt-4 max-w-2xl rounded-lg bg-red-500/20 px-4 py-2 text-xs text-red-200">
                {error}
              </div>
            )}
          </div>
        </section>

        {/* Clean 6 Quick-Start Pathways */}
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6 text-center">
            <h2 className="text-lg font-semibold text-[#0D1427]">
              Or start with a solution area
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {QUICK_STARTS.map((qs) => {
              const Icon = qs.icon;
              return (
                <button
                  key={qs.id}
                  type="button"
                  onClick={() => handleSend(qs.prompt, qs.id)}
                  className="group flex items-start gap-4 rounded-xl border border-[#EAECF1] bg-white p-5 text-left transition hover:border-[#3970FF] hover:shadow-md"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#F6F7FA] text-[#3970FF] transition group-hover:bg-[#3970FF] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0D1427]">{qs.title}</h3>
                    <p className="mt-1 text-sm text-[#747474]">{qs.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // --- CLEAN SPLIT-PANE CONVERSATION & CONTEXT WORKSPACE ---
  const filledReqEntries = Object.entries(chatState.requirement).filter(([, v]) => Boolean(v && v.trim()));
  const activeComparison = customCompare || chatState.comparison_table;

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT PANE: CLEAN CONVERSATION */}
        <section className="flex h-[calc(100vh-150px)] flex-col overflow-hidden rounded-xl border border-[#EAECF1] bg-white shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#EAECF1] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-[#0D1427]">HTL Solution Advisor</h2>
              <p className="text-xs text-[#747474]">{chatState.confidence.level}</p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D8E0] px-3 py-1.5 text-xs font-medium text-[#333333] hover:border-[#3970FF] hover:text-[#3970FF]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>New Enquiry</span>
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {chatState.messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isLatestAssistant = !isUser && idx === chatState.messages.length - 1;
              const fbStatus = feedbackGiven[msg.id];

              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? "bg-[#3970FF] text-white"
                        : "border border-[#EAECF1] bg-[#F6F7FA] text-[#191919]"
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <div className="space-y-1.5 whitespace-pre-wrap">
                        {msg.content.split("\n").map((line, i) => {
                          if (line.startsWith("### ")) {
                            return (
                              <div key={i} className="pt-1 text-xs font-bold uppercase tracking-wide text-[#0D1427]">
                                {line.replace("### ", "")}
                              </div>
                            );
                          }
                          return (
                            <p key={i} className={line.startsWith("• ") ? "pl-2 text-[#333333]" : ""}>
                              {line.replace(/\*\*/g, "")}
                            </p>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Clean Suggested Reply Pills */}
                  {isLatestAssistant && msg.suggested_replies?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.suggested_replies.map((sr) => (
                        <button
                          key={sr}
                          type="button"
                          onClick={() => (sr === "Start new requirement" ? handleReset() : handleSend(sr))}
                          className="rounded-full border border-[#3970FF]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#3970FF] transition hover:bg-[#3970FF] hover:text-white"
                        >
                          {sr}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Minimal Feedback */}
                  {!isUser && (chatState.recommendations.length > 0 || chatState.consulting_brief || chatState.software_architecture) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#747474]">
                      {fbStatus === "submitted" ? (
                        <span className="text-emerald-700">Feedback recorded — thank you.</span>
                      ) : fbStatus === "no" ? (
                        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#EAECF1] bg-white p-2">
                          <span>What was missing?</span>
                          <select
                            value={missingReason}
                            onChange={(e) => setMissingReason(e.target.value)}
                            className="rounded border border-[#D6D8E0] px-2 py-0.5 text-xs text-[#191919]"
                          >
                            <option>Wrong product</option>
                            <option>Need more technical information</option>
                            <option>Need different solution</option>
                            <option>Need human expert</option>
                            <option>Other</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, false, missingReason)}
                            className="rounded bg-[#0D1427] px-2.5 py-0.5 text-xs text-white"
                          >
                            Send
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>Helpful?</span>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, true)}
                            className="rounded p-1 hover:bg-[#F6F7FA] hover:text-[#0D1427]"
                            title="Yes"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setFeedbackGiven((p) => ({ ...p, [msg.id]: "no" }))}
                            className="rounded p-1 hover:bg-[#F6F7FA] hover:text-[#0D1427]"
                            title="No"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <div className="border-t border-[#EAECF1] bg-white p-3.5">
            {error && <div className="mb-2 text-xs text-red-600">{error}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="flex items-center gap-2 rounded-xl border border-[#D6D8E0] bg-[#F6F7FA] px-3 py-1.5 focus-within:border-[#3970FF] focus-within:bg-white"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe your requirement or reply..."
                className="flex-1 bg-transparent py-1.5 text-sm text-[#191919] placeholder-[#878991] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3970FF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#295be0] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{loading ? "..." : "Send"}</span>
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT PANE: SIMPLIFIED CONTEXT WORKSPACE */}
        <section className="flex h-[calc(100vh-150px)] flex-col overflow-hidden rounded-xl border border-[#EAECF1] bg-white shadow-sm lg:col-span-7">
          {/* Clean Top Bar + 3 Simple Tabs */}
          <div className="border-b border-[#EAECF1] px-5 pt-3.5">
            <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-[#4c4c4c]">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Requirement understood
              </span>
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  chatState.confidence.application_identified ? "text-emerald-700" : "text-[#878991]"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Application identified
              </span>
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  chatState.confidence.key_parameters_pending ? "text-amber-700" : "text-emerald-700"
                }`}
              >
                {chatState.confidence.key_parameters_pending ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {chatState.confidence.key_parameters_pending
                  ? "Key parameters pending"
                  : "Parameters defined"}
              </span>
            </div>

            <div className="flex gap-6">
              {[
                { id: "solutions" as RightTab, label: "Recommended Solutions" },
                { id: "requirement" as RightTab, label: `Requirement Summary (${filledReqEntries.length})` },
                { id: "handoff" as RightTab, label: "Connect with HTL" },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`border-b-2 pb-2.5 text-xs font-semibold transition sm:text-sm ${
                      active
                        ? "border-[#3970FF] text-[#3970FF]"
                        : "border-transparent text-[#747474] hover:text-[#0D1427]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 space-y-5 overflow-y-auto bg-[#F6F7FA]/40 p-5">
            {activeTab === "solutions" && (
              <>
                {/* Comparison Matrix (when active) */}
                {activeComparison && activeComparison.rows?.length > 0 && (
                  <div className="rounded-xl border border-[#EAECF1] bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0D1427]">Product Comparison</h3>
                      <button
                        type="button"
                        onClick={() => setCustomCompare(null)}
                        className="text-xs text-[#747474] hover:text-[#191919]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-3 overflow-x-auto rounded-lg border border-[#EAECF1]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F6F7FA] text-[#0D1427]">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Parameter</th>
                            {activeComparison.products?.map((p: any) => (
                              <th key={p.id} className="px-3 py-2 font-semibold">{p.product_name}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAECF1]">
                          {activeComparison.rows.map((r: any) => (
                            <tr key={r.parameter}>
                              <td className="px-3 py-2 font-medium text-[#333333]">{r.parameter}</td>
                              {r.values.map((val: string, idx: number) => (
                                <td key={idx} className="px-3 py-2 text-[#4c4c4c]">
                                  {val.startsWith("http") ? (
                                    <a href={val} target="_blank" rel="noreferrer" className="text-[#3970FF] hover:underline">
                                      View Source
                                    </a>
                                  ) : (
                                    val
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Software Architecture Brief (when active) */}
                {chatState.software_architecture && (
                  <div className="rounded-xl border border-[#EAECF1] bg-white p-5 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[#3970FF]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#3970FF]">
                        {chatState.software_architecture.label}
                      </span>
                      <span className="text-[11px] text-[#747474]">ISO 9001:2015 SDLC</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0D1427]">
                      {chatState.software_architecture.software_domain}
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {chatState.software_architecture.proposed_layers.map((l, i) => (
                        <div key={i} className="rounded-lg border border-[#EAECF1] bg-[#F6F7FA] p-3 text-xs">
                          <div className="font-semibold text-[#0D1427]">{l.htl_division}</div>
                          <p className="mt-1 text-[#4c4c4c]">{l.scope}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {chatState.software_architecture.verified_technologies_from_htl.map((tech) => (
                        <span key={tech} className="rounded-full border border-[#EAECF1] bg-white px-2.5 py-0.5 text-[11px] text-[#333333]">
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Consulting Brief (when active) */}
                {chatState.consulting_brief && (
                  <div className="rounded-xl border border-[#EAECF1] bg-white p-5 shadow-sm space-y-3">
                    <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                      {chatState.consulting_brief.label}
                    </span>
                    <p className="text-xs text-[#747474]">{chatState.consulting_brief.disclaimer}</p>
                    <div className="space-y-2 text-xs text-[#333333]">
                      <p><strong>1. Problem Understanding:</strong> {chatState.consulting_brief.problem_understanding}</p>
                      <p><strong>2. Current State:</strong> {chatState.consulting_brief.current_state}</p>
                      <div>
                        <strong>3. Key Challenges:</strong>
                        <ul className="mt-1 list-disc pl-4">{chatState.consulting_brief.key_challenges.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <strong>4. Potential HTL Technology Areas:</strong>
                        <ul className="mt-1 list-disc pl-4">{chatState.consulting_brief.potential_technology_areas.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <strong>5. Possible Approach:</strong>
                        <ul className="mt-1 list-disc pl-4">{chatState.consulting_brief.possible_approach.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <strong>6. Information Required:</strong>
                        <ul className="mt-1 list-disc pl-4">{chatState.consulting_brief.information_required.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <p className="font-medium text-[#3970FF]"><strong>7. Next Step:</strong> {chatState.consulting_brief.recommended_next_step}</p>
                    </div>
                  </div>
                )}

                {/* Hardware Recommendations */}
                {chatState.no_match ? (
                  <div className="rounded-xl border border-amber-200 bg-white p-6 text-center shadow-sm">
                    <h3 className="text-base font-semibold text-[#0D1427]">
                      No Verified Catalogue Match Found
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm text-[#4c4c4c]">
                      I couldn&apos;t identify a sufficiently verified HTL solution from the available catalogue. Your requirement may still be addressable via a custom integration or technology partner.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("handoff")}
                      className="mt-4 rounded-lg bg-[#3970FF] px-5 py-2 text-xs font-medium text-white hover:bg-[#295be0]"
                    >
                      Connect with HTL Technical Team
                    </button>
                  </div>
                ) : chatState.recommendations.length > 0 ? (
                  <>
                    {selectedCompare.length >= 2 && (
                      <div className="flex items-center justify-between rounded-lg border border-[#3970FF]/30 bg-[#3970FF]/5 px-4 py-2.5 text-xs">
                        <span className="font-medium text-[#0D1427]">
                          {selectedCompare.length} machines selected for comparison
                        </span>
                        <button
                          type="button"
                          onClick={runCompareSelected}
                          className="rounded-lg bg-[#3970FF] px-3.5 py-1.5 font-medium text-white hover:bg-[#295be0]"
                        >
                          Compare Selected
                        </button>
                      </div>
                    )}

                    {chatState.combined_solution && (
                      <div className="rounded-xl border border-[#EAECF1] bg-white p-4 shadow-sm">
                        <div className="text-xs font-semibold text-[#3970FF]">
                          Combined HTL Solution Architecture
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {chatState.combined_solution.components.map((c, idx) => (
                            <div key={idx} className="rounded-lg bg-[#F6F7FA] p-2.5 text-xs">
                              <div className="font-semibold text-[#0D1427]">{c.htl_offering}</div>
                              <div className="text-[11px] text-[#747474]">{c.role_in_solution}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-4">
                      {chatState.recommendations.map((rec) => (
                        <ProductCard
                          key={rec.product.id}
                          recommendation={rec}
                          selectedForCompare={selectedCompare.includes(rec.product.id)}
                          onToggleCompare={toggleCompare}
                          onViewDetails={setModalProduct}
                          onTalkToSales={() => setActiveTab("handoff")}
                        />
                      ))}
                    </div>
                  </>
                ) : !chatState.consulting_brief && !chatState.software_architecture ? (
                  <div className="rounded-xl border border-dashed border-[#D6D8E0] bg-white p-10 text-center">
                    <h3 className="text-sm font-semibold text-[#0D1427]">
                      Clarifying Your Requirement
                    </h3>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#747474]">
                      Answer the quick questions on the left so I can match verified HTL equipment, software, or consulting solutions accurately.
                    </p>
                  </div>
                ) : null}

                {chatState.retrieved_sources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#747474]">
                    <span>Sources:</span>
                    {chatState.retrieved_sources.map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#EAECF1] bg-white px-2.5 py-0.5 text-[11px] text-[#3970FF] hover:underline"
                      >
                        <span>{s.title}</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === "requirement" && (
              <div className="rounded-xl border border-[#EAECF1] bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-[#0D1427]">Structured Requirement Summary</h3>
                <p className="mt-0.5 text-xs text-[#747474]">
                  Automatically extracted from your conversation.
                </p>

                {filledReqEntries.length === 0 ? (
                  <p className="mt-4 text-xs text-[#747474]">No parameters captured yet.</p>
                ) : (
                  <div className="mt-3 overflow-hidden rounded-lg border border-[#EAECF1]">
                    <table className="w-full text-left text-xs">
                      <tbody className="divide-y divide-[#EAECF1]">
                        {filledReqEntries.map(([k, v]) => (
                          <tr key={k} className="odd:bg-[#F6F7FA]/60">
                            <th className="w-1/3 px-3.5 py-2.5 font-medium capitalize text-[#4c4c4c]">
                              {k.replace(/_/g, " ")}
                            </th>
                            <td className="px-3.5 py-2.5 text-[#191919]">{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {chatState.confidence.pending_parameter_names.length > 0 && (
                  <div className="mt-4 rounded-lg bg-[#F6F7FA] p-3.5 text-xs text-[#4c4c4c]">
                    <div className="font-semibold text-[#0D1427]">Helpful details still pending:</div>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {chatState.confidence.pending_parameter_names.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {activeTab === "handoff" && (
              <HandoffPanel
                sessionId={chatState.session_id}
                pathway={chatState.pathway}
                requirement={chatState.requirement}
              />
            )}
          </div>
        </section>
      </div>

      <ProductDetailModal
        product={modalProduct}
        onClose={() => setModalProduct(null)}
        onTalkToSales={() => setActiveTab("handoff")}
      />
    </div>
  );
}
