"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  ExternalLink,
  HelpCircle,
  Layers,
  MessageSquare,
  PhoneCall,
  Quote,
  RefreshCw,
  Send,
  Sparkles,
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
    accent: "from-blue-500 to-indigo-600",
    prompt: "I need a machine/equipment for semiconductor or advanced manufacturing.",
  },
  {
    id: "semiconductor",
    title: "Semiconductor",
    subtitle: "I have a semiconductor process requirement",
    icon: Cpu,
    accent: "from-cyan-500 to-blue-600",
    prompt: "I have a semiconductor process requirement.",
  },
  {
    id: "software",
    title: "Software & AI",
    subtitle: "I need software, AI or automation",
    icon: Code2,
    accent: "from-violet-500 to-blue-600",
    prompt: "We need software, AI or automation for our equipment or manufacturing process.",
  },
  {
    id: "integration",
    title: "Integration",
    subtitle: "I need to integrate equipment/software",
    icon: Layers,
    accent: "from-emerald-500 to-teal-600",
    prompt: "I need to integrate semiconductor equipment with software, SECS/GEM or supervisory systems.",
  },
  {
    id: "consulting",
    title: "Consulting",
    subtitle: "I need technical/strategy consulting",
    icon: Compass,
    accent: "from-amber-500 to-orange-600",
    prompt: "I need technical or strategy consulting for a semiconductor or manufacturing initiative.",
  },
  {
    id: "not_sure",
    title: "Not Sure",
    subtitle: "I have a problem but don't know what solution I need",
    icon: HelpCircle,
    accent: "from-slate-600 to-slate-800",
    prompt: "I have a technical problem but I am not sure what solution I need.",
  },
];

const HERO_SHOWCASE = [
  {
    name: "Dione-CIS (AOI Tool)",
    category: "Photomask Inspection",
    highlight: "5\"–9\" semiconductor photomask die-to-die & die-to-database AOI with simultaneous transmission & reflection.",
    image: "https://htlco.co.in/wp-content/uploads/2025/12/dione_banner.png",
    query: "Tell me about Dione-CIS for semiconductor photomask defect inspection",
  },
  {
    name: "MICROTECH Pattern Generator LW405",
    category: "Maskless Lithography",
    highlight: "Direct-write laser lithography down to ~0.7 µm line width across substrates up to ~13\" × 13\".",
    image: "https://htlco.co.in/wp-content/uploads/2025/11/MICROTECH.png",
    query: "Pattern Generator LW405",
  },
  {
    name: "Arradiance ALD & MLD Systems",
    category: "Thin-Film Deposition",
    highlight: "Atomic Layer & Molecular Layer Deposition (GEMStar XT & PRIME) plus Foundry coating services.",
    image: "https://htlco.co.in/wp-content/uploads/2025/11/ARRADIANCE.png",
    query: "I need an Atomic Layer Deposition (ALD) system",
  },
  {
    name: "Wayland Additive Calibur 3",
    category: "Electron Beam Metal AM",
    highlight: "NeuBeam hot-part 5 kW electron beam AM for stress-free titanium, nickel, and pure tungsten parts.",
    image: "https://htlco.co.in/wp-content/uploads/2025/11/Picture9.png",
    query: "I want to print titanium and tungsten parts using electron beam 3D printing.",
  },
];

const ACTIVE_EXPLORER_CARDS = [
  { title: "Photomask & Wafer Inspection", desc: "Dione-CIS, Gemini, PMARS-CRGS, Venus, Mercury & Film Metrology", query: "Photomask defect inspection (AOI)" },
  { title: "Photomask Repair Systems", desc: "Pictor2323 Laser CVD, CRS400S/S+, Sculptor1820 & Draco FIB", query: "I need a photomask defect repair system" },
  { title: "Lithography & Mask Aligners", desc: "LW405, DL-1000, POLOS BEAM, PALET, NILT CNI & UV Aligners", query: "Maskless direct-write lithography for R&D prototyping" },
  { title: "Deposition & ESD Monitoring", desc: "Arradiance ALD/MLD platforms & ESTION E-Reticle / E-Wafer", query: "I need ALD deposition or cleanroom ESD monitoring" },
  { title: "Metal 3D Printing & Micro-AM", desc: "Wayland Calibur 3, Aconity3D LPBF, RPMI DED & Micro Printing", query: "Metal 3D printing and additive manufacturing" },
  { title: "Software, EOI-AI & SECS/GEM", desc: "AI defect classification, machine vision, SCADA, HMI & firmware", query: "We need HMI, AI defect classification and SECS/GEM software" },
];

const ROTATING_PLACEHOLDERS = [
  "Describe what you're building or looking for... (e.g. photomask inspection machine)",
  "Ask about a specific machine... (e.g. Pattern Generator LW405 or Pictor2323)",
  "Need custom software or AI? (e.g. EOI-AI defect classification & SECS/GEM)",
  "Just say 'Hi' or describe your challenge in plain words...",
];

const THINKING_PHASES = [
  "Reading your message carefully...",
  "Checking HTL's verified equipment & software catalogue...",
  "Reviewing technical fit, capabilities & limitations...",
  "Preparing a clear, honest recommendation for you...",
];

const STARTER_CHIPS = [
  { label: "Inspect Photomasks", query: "I need a machine to inspect semiconductor photomasks." },
  { label: "Pattern Generator LW405", query: "Pattern Generator LW405" },
  { label: "AI & SECS/GEM Software", query: "We need HMI, AI defect classification and SECS/GEM software." },
  { label: "Metal 3D Printing", query: "I want to print titanium and tungsten parts using electron beam 3D printing." },
  { label: "About HTL India", query: "Tell me about HTL Co. India" },
];

type RightTab = "solutions" | "requirement" | "handoff";

export default function AdvisorHomePage() {
  const [chatState, setChatState] = useState<ChatResponse | null>(null);
  const [pendingUserMsg, setPendingUserMsg] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [showcaseIdx, setShowcaseIdx] = useState(0);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<RightTab>("solutions");
  const [selectedCompare, setSelectedCompare] = useState<string[]>([]);
  const [customCompare, setCustomCompare] = useState<any>(null);
  const [modalProduct, setModalProduct] = useState<ProductRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, "yes" | "no" | "submitted">>({});
  const [missingReason, setMissingReason] = useState("Need more technical information");

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % ROTATING_PLACEHOLDERS.length);
    }, 3600);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setShowcaseIdx((i) => (i + 1) % HERO_SHOWCASE.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!loading) {
      setThinkingIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setThinkingIdx((i) => (i + 1) % THINKING_PHASES.length);
    }, 1150);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatState?.messages.length, pendingUserMsg, loading]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  async function handleSend(text: string, quickStartPathway?: string | null) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setError("");
    setLoading(true);
    setPendingUserMsg(trimmed);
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
        setActiveTab("solutions");
      }
    } catch (e: any) {
      setError(e.message || "Unable to reach the HTL AI Solution Advisor backend.");
    } finally {
      setPendingUserMsg(null);
      setLoading(false);
    }
  }

  function handleReset() {
    setChatState(null);
    setPendingUserMsg(null);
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
    if (helpful || reason) {
      showToast("Feedback recorded for the HTL team");
    }
  }

  const featured = HERO_SHOWCASE[showcaseIdx];

  // --- FULL-SCREEN RICH ANIMATED LANDING SCREEN ---
  if (!chatState) {
    return (
      <div className="w-full">
        {/* Full-Bleed Split Hero */}
        <section className="relative overflow-hidden bg-[#0D1427] px-4 py-12 text-white sm:px-8 lg:py-16">
          <div className="htl-hero-grid pointer-events-none absolute inset-0 opacity-75" />
          <div className="animate-ambient pointer-events-none absolute -top-24 left-1/4 h-96 w-[40rem] -translate-x-1/2 rounded-full bg-[#3970FF]/25 blur-3xl" />
          <div className="animate-ambient-reverse pointer-events-none absolute -bottom-24 right-1/4 h-80 w-[34rem] rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="animate-scan pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-[#3970FF]/20 to-transparent" />

          <div className="relative mx-auto grid w-full max-w-[1600px] grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left Column: Warm Greeting, Headline & Main Prompt */}
            <div className="lg:col-span-7">
              <div className="animate-fade-up inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-sm font-medium text-[#8ed1fc] backdrop-blur-md">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                <span>Hi! I&apos;m HTL Co. India&apos;s AI Solution Advisor</span>
              </div>

              <h1
                className="animate-fade-up mt-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl"
                style={{ animationDelay: "70ms" }}
              >
                How can HTL help you?
              </h1>
              <p
                className="animate-fade-up mt-4 max-w-2xl text-lg leading-relaxed text-slate-300 sm:text-xl"
                style={{ animationDelay: "140ms" }}
              >
                Tell us what you are trying to build, manufacture, inspect, automate or improve. Our AI Solution Advisor will help structure your requirement and identify relevant HTL technologies.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend(input);
                }}
                style={{ animationDelay: "210ms" }}
                className="animate-fade-up mt-7 flex max-w-3xl items-center gap-2 rounded-2xl bg-white p-2.5 shadow-2xl shadow-black/35 ring-1 ring-white/25 transition-all duration-300 focus-within:scale-[1.01] focus-within:ring-4 focus-within:ring-[#3970FF]/45"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={ROTATING_PLACEHOLDERS[placeholderIdx]}
                  className="flex-1 bg-transparent px-4 py-3 text-base text-[#191919] placeholder-[#878991] focus:outline-none sm:text-lg"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  className="group inline-flex items-center gap-2 rounded-xl bg-[#3970FF] px-6 py-3.5 text-base font-semibold text-white shadow-md shadow-[#3970FF]/30 transition-all duration-200 hover:bg-[#295be0] active:scale-95 disabled:opacity-40 sm:text-lg"
                >
                  <span>{loading ? "Thinking..." : "Ask Advisor"}</span>
                  <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </form>

              {loading && (
                <div className="animate-fade-in mt-4 inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/10 px-5 py-2.5 text-sm text-cyan-200 backdrop-blur-md">
                  <div className="relative flex h-5 w-5 items-center justify-center">
                    <span className="animate-spin-slow absolute inset-0 rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
                    <Sparkles className="h-3 w-3 text-cyan-200" />
                  </div>
                  <span>{THINKING_PHASES[thinkingIdx]}</span>
                </div>
              )}

              {/* 1-Click Starter Chips */}
              <div
                className="animate-fade-up mt-5 flex flex-wrap items-center gap-2"
                style={{ animationDelay: "270ms" }}
              >
                <span className="text-sm text-slate-400">Try asking:</span>
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSend(chip.query)}
                    className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-sm text-slate-200 backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3970FF] hover:bg-[#3970FF]/30 hover:text-white"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Verified HTL Trust Stats */}
              <div
                className="animate-fade-up mt-8 grid max-w-2xl grid-cols-2 gap-3 border-t border-white/10 pt-6 sm:grid-cols-4"
                style={{ animationDelay: "330ms" }}
              >
                {[
                  { num: "50+", label: "Projects Completed" },
                  { num: "30+", label: "Years Experience" },
                  { num: "30+", label: "Happy Clients" },
                  { num: "99%", label: "Client Satisfaction" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="text-2xl font-bold text-white sm:text-3xl">{stat.num}</div>
                    <div className="text-xs text-slate-400 sm:text-sm">{stat.label}</div>
                  </div>
                ))}
              </div>

              {error && (
                <div className="animate-fade-in mt-4 max-w-2xl rounded-lg bg-red-500/20 px-4 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}
            </div>

            {/* Right Column: Live Rotating HTL Technology Showcase Card */}
            <div className="animate-fade-up lg:col-span-5" style={{ animationDelay: "220ms" }}>
              <div className="animate-float-gentle rounded-3xl border border-white/15 bg-white/[0.07] p-6 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#3970FF]/25 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#8ed1fc]">
                    Featured HTL Technology
                  </span>
                  <div className="flex gap-1.5">
                    {HERO_SHOWCASE.map((item, idx) => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => setShowcaseIdx(idx)}
                        aria-label={`Show ${item.name}`}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          idx === showcaseIdx ? "w-6 bg-[#3970FF]" : "w-2 bg-white/30 hover:bg-white/60"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div key={featured.name} className="animate-fade-in mt-4">
                  <div className="flex h-52 items-center justify-center overflow-hidden rounded-2xl bg-white p-4 shadow-inner">
                    <img
                      src={featured.image}
                      alt={featured.name}
                      className="max-h-full object-contain transition-transform duration-500 hover:scale-105"
                    />
                  </div>
                  <div className="mt-4 text-sm font-medium text-[#8ed1fc]">{featured.category}</div>
                  <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">{featured.name}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
                    {featured.highlight}
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleSend(featured.query)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#3970FF]"
                  >
                    <span>Explore {featured.name} with Advisor</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 6 Quick-Start Pathways */}
        <section className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8">
          <div className="animate-fade-up mb-8 flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
            <div>
              <h2 className="text-2xl font-bold text-[#0D1427] sm:text-3xl">
                Choose how you&apos;d like to start
              </h2>
              <p className="mt-1 text-base text-[#747474] sm:text-lg">
                Select any area below and I&apos;ll guide you step by step — no technical jargon required
              </p>
            </div>
            <span className="rounded-full border border-[#EAECF1] bg-white px-4 py-1.5 text-sm font-medium text-[#4c4c4c]">
              ISO 9001:2015 • SEMI Member • Bangalore & Kolkata
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {QUICK_STARTS.map((qs, idx) => {
              const Icon = qs.icon;
              return (
                <button
                  key={qs.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSend(qs.prompt, qs.id)}
                  style={{ animationDelay: `${120 + idx * 60}ms` }}
                  className="group animate-fade-up relative flex items-start gap-4 overflow-hidden rounded-2xl border border-[#EAECF1] bg-white p-6 text-left shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-[#3970FF] hover:shadow-xl hover:shadow-[#3970FF]/10 active:scale-[0.99] disabled:opacity-60"
                >
                  <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${qs.accent} text-white shadow-md transition-transform duration-300 group-hover:rotate-3 group-hover:scale-110`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-[#0D1427] transition-colors group-hover:text-[#3970FF] sm:text-xl">
                        {qs.title}
                      </h3>
                      <ArrowRight className="h-5 w-5 -translate-x-1 text-[#3970FF] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
                    </div>
                    <p className="mt-1.5 text-base text-[#747474]">{qs.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 3-Step Flow + Real Customer Voices (Fills bottom cleanly) */}
          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#EAECF1] bg-white p-6 shadow-sm lg:col-span-7">
              <h3 className="text-lg font-bold text-[#0D1427]">How your conversation works</h3>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
                {[
                  {
                    step: "1",
                    title: "Share Your Goal",
                    desc: "Describe what you want to build, inspect, or automate in plain words.",
                    icon: MessageSquare,
                  },
                  {
                    step: "2",
                    title: "Matched & Verified",
                    desc: "I structure your needs, match HTL solutions, and flag anything needing validation.",
                    icon: Sparkles,
                  },
                  {
                    step: "3",
                    title: "Talk to HTL Experts",
                    desc: "Send a ready technical brief or request a callback from HTL engineers.",
                    icon: PhoneCall,
                  },
                ].map((item) => {
                  const StepIcon = item.icon;
                  return (
                    <div key={item.step} className="rounded-xl bg-[#F6F7FA] p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#3970FF]">
                        <StepIcon className="h-4 w-4" />
                        <span>Step {item.step}</span>
                      </div>
                      <div className="mt-1.5 text-base font-bold text-[#0D1427]">{item.title}</div>
                      <p className="mt-1 text-sm leading-relaxed text-[#4c4c4c]">{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#EAECF1] bg-white p-6 shadow-sm lg:col-span-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0D1427]">
                <Award className="h-4 w-4 text-[#3970FF]" />
                <span>Trusted Across Research & Industry</span>
              </div>
              <div className="mt-4 space-y-3">
                <div className="rounded-xl bg-[#F6F7FA] p-4 text-sm text-[#333333]">
                  <Quote className="mb-1 h-4 w-4 text-[#3970FF]" />
                  <p className="italic">
                    &ldquo;HTL Co. India helped us swiftly build our applications. Their expertise and responsiveness have been essential to our growth.&rdquo;
                  </p>
                  <div className="mt-1.5 text-xs font-semibold text-[#0D1427]">
                    Praveen KC — Scientist/Engineer-SF
                  </div>
                </div>
                <div className="rounded-xl bg-[#F6F7FA] p-4 text-sm text-[#333333]">
                  <p className="italic">
                    &ldquo;Great product quality, excellent customer services and satisfied with our interactions.&rdquo;
                  </p>
                  <div className="mt-1.5 text-xs font-semibold text-[#0D1427]">
                    Dr Prabhat K Dwivedi — Center for Nanoscience, IIT Kanpur
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // --- FULL-SCREEN SPLIT-PANE CONVERSATION & CONTEXT WORKSPACE ---
  const filledReqEntries = Object.entries(chatState.requirement).filter(([, v]) => Boolean(v && v.trim()));
  const activeComparison = customCompare || chatState.comparison_table;

  const progressStepsDone =
    (chatState.confidence.requirement_understood ? 1 : 0) +
    (chatState.confidence.application_identified ? 1 : 0) +
    (!chatState.confidence.key_parameters_pending ? 1 : 0);
  const progressWidth = progressStepsDone === 3 ? "100%" : progressStepsDone === 2 ? "68%" : "35%";

  return (
    <div className="animate-fade-in relative mx-auto w-full max-w-[1680px] px-4 py-4 sm:px-8">
      {toast && (
        <div className="animate-fade-up fixed bottom-6 right-6 z-50 rounded-xl bg-[#0D1427] px-5 py-3 text-sm font-medium text-white shadow-xl">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT PANE: CONVERSATION */}
        <section className="flex min-h-[600px] flex-col overflow-hidden rounded-2xl border border-[#EAECF1] bg-white shadow-sm lg:col-span-5 lg:h-[calc(100vh-132px)]">
          <div className="flex items-center justify-between border-b border-[#EAECF1] px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#3970FF]/10 text-[#3970FF]">
                <Bot className={`h-5 w-5 ${loading ? "animate-pulse" : ""}`} />
                <span
                  className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${
                    loading ? "animate-ping bg-[#3970FF]" : "bg-emerald-500"
                  }`}
                />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0D1427] sm:text-lg">HTL Solution Advisor</h2>
                <p className="text-xs text-[#747474] sm:text-sm">
                  {loading ? "Thinking & checking verified catalogue..." : chatState.confidence.level}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D8E0] px-3.5 py-2 text-sm font-medium text-[#333333] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3970FF] hover:text-[#3970FF]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Start Over</span>
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {chatState.messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isLatestAssistant = !isUser && idx === chatState.messages.length - 1;
              const fbStatus = feedbackGiven[msg.id];

              return (
                <div key={msg.id} className={`animate-msg-in flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[94%] rounded-2xl px-5 py-4 text-base leading-relaxed transition-shadow sm:text-[17px] ${
                      isUser
                        ? "bg-[#3970FF] text-white shadow-sm shadow-[#3970FF]/25"
                        : "border border-[#EAECF1] bg-[#F6F7FA] text-[#191919]"
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <div className="space-y-2.5 whitespace-pre-wrap">
                        {msg.content.split("\n").map((line, i) => {
                          if (line.startsWith("### ")) {
                            return (
                              <div key={i} className="pt-1.5 text-sm font-bold uppercase tracking-wide text-[#0D1427]">
                                {line.replace("### ", "")}
                              </div>
                            );
                          }
                          return (
                            <p key={i} className={line.startsWith("• ") ? "pl-2 text-[#2b2b2b]" : ""}>
                              {line.replace(/\*\*/g, "")}
                            </p>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {isLatestAssistant && !loading && msg.suggested_replies?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {msg.suggested_replies.map((sr, sIdx) => (
                        <button
                          key={sr}
                          type="button"
                          onClick={() => (sr === "Start new requirement" ? handleReset() : handleSend(sr))}
                          style={{ animationDelay: `${sIdx * 45}ms` }}
                          className="animate-fade-up rounded-full border border-[#3970FF]/35 bg-white px-4 py-2 text-sm font-medium text-[#3970FF] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#3970FF] hover:text-white hover:shadow-md"
                        >
                          {sr}
                        </button>
                      ))}
                    </div>
                  )}

                  {!isUser && (chatState.recommendations.length > 0 || chatState.consulting_brief || chatState.software_architecture) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-[#747474]">
                      {fbStatus === "submitted" ? (
                        <span className="animate-fade-in text-emerald-700">Feedback recorded — thank you.</span>
                      ) : fbStatus === "no" ? (
                        <div className="animate-fade-in flex flex-wrap items-center gap-2 rounded-lg border border-[#EAECF1] bg-white p-2.5">
                          <span>What was missing?</span>
                          <select
                            value={missingReason}
                            onChange={(e) => setMissingReason(e.target.value)}
                            className="rounded border border-[#D6D8E0] px-2 py-1 text-sm text-[#191919]"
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
                            className="rounded bg-[#0D1427] px-3 py-1 text-sm text-white"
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
                            className="rounded p-1 transition hover:scale-110 hover:bg-[#F6F7FA] hover:text-emerald-600"
                            title="Yes"
                          >
                            <ThumbsUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setFeedbackGiven((p) => ({ ...p, [msg.id]: "no" }))}
                            className="rounded p-1 transition hover:scale-110 hover:bg-[#F6F7FA] hover:text-red-500"
                            title="No"
                          >
                            <ThumbsDown className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {pendingUserMsg && (
              <div className="animate-msg-in flex flex-col items-end">
                <div className="max-w-[94%] rounded-2xl bg-[#3970FF] px-5 py-4 text-base text-white shadow-sm sm:text-[17px]">
                  <p className="whitespace-pre-wrap">{pendingUserMsg}</p>
                </div>
              </div>
            )}

            {loading && (
              <div className="animate-msg-in flex items-start">
                <div className="relative w-full max-w-[94%] overflow-hidden rounded-2xl border border-[#3970FF]/25 bg-gradient-to-br from-[#F6F7FA] to-blue-50/80 px-5 py-4 shadow-sm">
                  <div className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent" />
                  <div className="relative flex items-center gap-3.5">
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
                      <span className="animate-spin-slow absolute inset-0 rounded-full border-2 border-[#3970FF]/20 border-t-[#3970FF]" />
                      <Sparkles className="h-4 w-4 animate-pulse text-[#3970FF]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-semibold text-[#0D1427]">
                          HTL AI is thinking
                        </span>
                        <div className="flex h-4 items-end gap-0.5">
                          <span className="wave-bar-1 h-full w-1 rounded-full bg-[#3970FF]" />
                          <span className="wave-bar-2 h-full w-1 rounded-full bg-[#3970FF]" />
                          <span className="wave-bar-3 h-full w-1 rounded-full bg-[#3970FF]" />
                          <span className="wave-bar-4 h-full w-1 rounded-full bg-[#3970FF]" />
                        </div>
                      </div>
                      <p key={thinkingIdx} className="animate-fade-in mt-0.5 text-sm text-[#4c4c4c]">
                        {THINKING_PHASES[thinkingIdx]}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <div className="border-t border-[#EAECF1] bg-white p-4">
            {error && <div className="mb-2 text-sm text-red-600">{error}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="flex items-center gap-2 rounded-xl border border-[#D6D8E0] bg-[#F6F7FA] px-4 py-2 transition-all duration-200 focus-within:border-[#3970FF] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3970FF]/20"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type your reply or ask another question..."
                className="flex-1 bg-transparent py-1.5 text-base text-[#191919] placeholder-[#878991] focus:outline-none sm:text-[17px]"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3970FF] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#295be0] active:scale-95 disabled:opacity-40 sm:text-base"
              >
                <Send className="h-4 w-4" />
                <span>{loading ? "..." : "Send"}</span>
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT PANE: NEVER-EMPTY ADAPTIVE WORKSPACE */}
        <section className="flex min-h-[600px] flex-col overflow-hidden rounded-2xl border border-[#EAECF1] bg-white shadow-sm lg:col-span-7 lg:h-[calc(100vh-132px)]">
          <div className="border-b border-[#EAECF1] px-6 pt-4">
            <div className="mb-2.5 flex flex-wrap items-center gap-5 text-sm text-[#4c4c4c]">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Requirement understood
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-medium transition-colors duration-300 ${
                  chatState.confidence.application_identified ? "text-emerald-700" : "text-[#878991]"
                }`}
              >
                <CheckCircle2 className="h-4 w-4" /> Application identified
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-medium transition-colors duration-300 ${
                  chatState.confidence.key_parameters_pending ? "text-amber-700" : "text-emerald-700"
                }`}
              >
                {chatState.confidence.key_parameters_pending ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {chatState.confidence.key_parameters_pending
                  ? "Key parameters pending"
                  : "Parameters defined"}
              </span>
            </div>

            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EAECF1]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#3970FF] via-cyan-500 to-emerald-500 transition-all duration-700 ease-out"
                style={{ width: progressWidth }}
              />
            </div>

            <div className="flex gap-8">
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
                    className={`border-b-2 pb-3 text-sm font-semibold transition-all duration-200 sm:text-base ${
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

          <div key={activeTab} className="animate-fade-in flex-1 space-y-5 overflow-y-auto bg-[#F6F7FA]/45 p-6">
            {activeTab === "solutions" && (
              <>
                {activeComparison && activeComparison.rows?.length > 0 && (
                  <div className="animate-fade-up rounded-2xl border border-[#EAECF1] bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-[#0D1427]">Product Comparison</h3>
                      <button
                        type="button"
                        onClick={() => setCustomCompare(null)}
                        className="text-sm text-[#747474] hover:text-[#191919]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-3 overflow-x-auto rounded-lg border border-[#EAECF1]">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[#F6F7FA] text-[#0D1427]">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Parameter</th>
                            {activeComparison.products?.map((p: any) => (
                              <th key={p.id} className="px-4 py-3 font-semibold">{p.product_name}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAECF1]">
                          {activeComparison.rows.map((r: any) => (
                            <tr key={r.parameter}>
                              <td className="px-4 py-3 font-medium text-[#333333]">{r.parameter}</td>
                              {r.values.map((val: string, idx: number) => (
                                <td key={idx} className="px-4 py-3 text-[#4c4c4c]">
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

                {chatState.software_architecture && (
                  <div className="animate-fade-up rounded-2xl border border-[#EAECF1] bg-white p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[#3970FF]/10 px-3 py-1 text-xs font-medium text-[#3970FF]">
                        {chatState.software_architecture.label}
                      </span>
                      <span className="text-xs text-[#747474]">ISO 9001:2015 SDLC</span>
                    </div>
                    <h3 className="text-xl font-bold text-[#0D1427]">
                      {chatState.software_architecture.software_domain}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {chatState.software_architecture.proposed_layers.map((l, i) => (
                        <div key={i} className="rounded-xl border border-[#EAECF1] bg-[#F6F7FA] p-4 text-sm transition hover:-translate-y-0.5 hover:border-[#3970FF]/40">
                          <div className="font-semibold text-[#0D1427]">{l.htl_division}</div>
                          <p className="mt-1 text-[#4c4c4c]">{l.scope}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {chatState.software_architecture.verified_technologies_from_htl.map((tech) => (
                        <span key={tech} className="rounded-full border border-[#EAECF1] bg-white px-3 py-1 text-xs text-[#333333]">
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {chatState.consulting_brief && (
                  <div className="animate-fade-up rounded-2xl border border-[#EAECF1] bg-white p-6 shadow-sm space-y-3">
                    <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">
                      {chatState.consulting_brief.label}
                    </span>
                    <p className="text-sm text-[#747474]">{chatState.consulting_brief.disclaimer}</p>
                    <div className="space-y-3 text-sm leading-relaxed text-[#333333] sm:text-base">
                      <p><strong>1. Problem Understanding:</strong> {chatState.consulting_brief.problem_understanding}</p>
                      <p><strong>2. Current State:</strong> {chatState.consulting_brief.current_state}</p>
                      <div>
                        <strong>3. Key Challenges:</strong>
                        <ul className="mt-1 list-disc pl-5">{chatState.consulting_brief.key_challenges.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <strong>4. Potential HTL Technology Areas:</strong>
                        <ul className="mt-1 list-disc pl-5">{chatState.consulting_brief.potential_technology_areas.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <strong>5. Possible Approach:</strong>
                        <ul className="mt-1 list-disc pl-5">{chatState.consulting_brief.possible_approach.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <strong>6. Information Required:</strong>
                        <ul className="mt-1 list-disc pl-5">{chatState.consulting_brief.information_required.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <p className="font-medium text-[#3970FF]"><strong>7. Next Step:</strong> {chatState.consulting_brief.recommended_next_step}</p>
                    </div>
                  </div>
                )}

                {chatState.no_match ? (
                  <div className="animate-fade-up rounded-2xl border border-amber-200 bg-white p-7 text-center shadow-sm">
                    <h3 className="text-xl font-semibold text-[#0D1427]">
                      No Verified Catalogue Match Found
                    </h3>
                    <p className="mx-auto mt-2 max-w-lg text-base text-[#4c4c4c]">
                      I couldn&apos;t identify a sufficiently verified HTL solution from the available catalogue. Your requirement may still be addressable via a custom integration or technology partner.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("handoff")}
                      className="mt-5 rounded-xl bg-[#3970FF] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#295be0]"
                    >
                      Connect with HTL Technical Team
                    </button>
                  </div>
                ) : chatState.recommendations.length > 0 ? (
                  <>
                    {selectedCompare.length >= 2 && (
                      <div className="animate-fade-in flex items-center justify-between rounded-xl border border-[#3970FF]/30 bg-[#3970FF]/5 px-4 py-3 text-sm">
                        <span className="font-medium text-[#0D1427]">
                          {selectedCompare.length} machines selected for comparison
                        </span>
                        <button
                          type="button"
                          onClick={runCompareSelected}
                          className="rounded-lg bg-[#3970FF] px-4 py-2 font-medium text-white transition hover:bg-[#295be0]"
                        >
                          Compare Selected
                        </button>
                      </div>
                    )}

                    {chatState.combined_solution && (
                      <div className="animate-fade-up rounded-2xl border border-[#EAECF1] bg-white p-5 shadow-sm">
                        <div className="text-base font-semibold text-[#3970FF]">
                          Combined HTL Solution Architecture
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {chatState.combined_solution.components.map((c, idx) => (
                            <div key={idx} className="rounded-xl bg-[#F6F7FA] p-3.5 text-sm">
                              <div className="font-semibold text-[#0D1427]">{c.htl_offering}</div>
                              <div className="mt-1 text-xs text-[#747474]">{c.role_in_solution}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-4">
                      {chatState.recommendations.map((rec, idx) => (
                        <ProductCard
                          key={rec.product.id}
                          index={idx}
                          recommendation={rec}
                          selectedForCompare={selectedCompare.includes(rec.product.id)}
                          onToggleCompare={toggleCompare}
                          onViewDetails={setModalProduct}
                          onTalkToSales={() => setActiveTab("handoff")}
                        />
                      ))}
                    </div>

                    <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3970FF]/25 bg-[#0D1427] px-6 py-5 text-white shadow-md">
                      <div>
                        <div className="text-xs font-semibold text-[#8ed1fc]">Ready for Technical Validation?</div>
                        <div className="mt-0.5 text-base font-medium sm:text-lg">
                          Share this structured brief with HTL Co. India&apos;s engineering & sales team.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("handoff")}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#3970FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#295be0]"
                      >
                        <PhoneCall className="h-4 w-4" />
                        <span>Connect with HTL</span>
                      </button>
                    </div>
                  </>
                ) : !chatState.consulting_brief && !chatState.software_architecture ? (
                  /* Rich Interactive Explorer during Clarifying Turns (Never Empty!) */
                  <div className="animate-fade-up space-y-5">
                    <div className="rounded-2xl border border-[#EAECF1] bg-white p-6 shadow-sm">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#3970FF]">
                        <Sparkles className="h-4 w-4" />
                        <span>Interactive Solution Guide</span>
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-[#0D1427]">
                        Narrow down by clicking any HTL domain below — or reply on the left
                      </h3>
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {ACTIVE_EXPLORER_CARDS.map((card, i) => (
                          <button
                            key={card.title}
                            type="button"
                            disabled={loading}
                            onClick={() => handleSend(card.query)}
                            style={{ animationDelay: `${i * 55}ms` }}
                            className="group animate-fade-up rounded-xl border border-[#EAECF1] bg-[#F6F7FA]/80 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3970FF] hover:bg-white hover:shadow-md"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-base font-bold text-[#0D1427] group-hover:text-[#3970FF]">
                                {card.title}
                              </span>
                              <ArrowRight className="h-4 w-4 text-[#3970FF] opacity-0 transition group-hover:opacity-100" />
                            </div>
                            <p className="mt-1 text-sm text-[#747474]">{card.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {filledReqEntries.length > 0 && (
                      <div className="rounded-2xl border border-[#EAECF1] bg-white p-5 shadow-sm">
                        <h4 className="text-sm font-bold uppercase tracking-wide text-[#747474]">
                          Captured So Far
                        </h4>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {filledReqEntries.map(([k, v]) => (
                            <span key={k} className="rounded-full border border-[#EAECF1] bg-[#F6F7FA] px-3 py-1 text-sm text-[#191919]">
                              <strong className="capitalize text-[#3970FF]">{k.replace(/_/g, " ")}:</strong> {v}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}

                {chatState.retrieved_sources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-sm text-[#747474]">
                    <span>Sources:</span>
                    {chatState.retrieved_sources.map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#EAECF1] bg-white px-3 py-1 text-xs text-[#3970FF] transition hover:border-[#3970FF]"
                      >
                        <span>{s.title}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === "requirement" && (
              <div className="animate-fade-up rounded-2xl border border-[#EAECF1] bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-[#0D1427]">Structured Requirement Summary</h3>
                <p className="mt-1 text-sm text-[#747474]">
                  Automatically extracted from your conversation.
                </p>

                {filledReqEntries.length === 0 ? (
                  <p className="mt-4 text-sm text-[#747474]">No parameters captured yet.</p>
                ) : (
                  <div className="mt-4 overflow-hidden rounded-lg border border-[#EAECF1]">
                    <table className="w-full text-left text-sm sm:text-base">
                      <tbody className="divide-y divide-[#EAECF1]">
                        {filledReqEntries.map(([k, v]) => (
                          <tr key={k} className="odd:bg-[#F6F7FA]/60">
                            <th className="w-1/3 px-4 py-3 font-medium capitalize text-[#4c4c4c]">
                              {k.replace(/_/g, " ")}
                            </th>
                            <td className="px-4 py-3 text-[#191919]">{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {chatState.confidence.pending_parameter_names.length > 0 && (
                  <div className="mt-4 rounded-xl bg-[#F6F7FA] p-4 text-sm text-[#4c4c4c]">
                    <div className="font-semibold text-[#0D1427]">Helpful details still pending:</div>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5">
                      {chatState.confidence.pending_parameter_names.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {activeTab === "handoff" && (
              <div className="animate-fade-up">
                <HandoffPanel
                  sessionId={chatState.session_id}
                  pathway={chatState.pathway}
                  requirement={chatState.requirement}
                />
              </div>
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
