import { useState, useEffect, useRef } from "react";
import logo from "../assets/RetailIQ-Logo-Just.png";
import dashboard from "../assets/dashboard.png";
import {
  Sparkles, Brain, LayoutGrid, BellRing, ArrowRight,
  TrendingUp, Zap, BarChart3,
  Upload, Wand2, LineChart, CheckCircle2, ChevronRight, X, Mail
} from "lucide-react";
import { Link } from "react-router-dom";
import { T } from "../theme/tokens";

// ─── Helpers ─────────────────────────────────────────────────────────────────
function Wordmark({ size = "text-xl" }) {
  return (
    <span className={`font-black tracking-tight ${size}`}>
      <span className="text-text-pri">Retail</span>
      <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">IQ</span>
    </span>
  );
}

function useInView(threshold = 0.15) {
  const ref = useRef(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setVis(true);
    }, { threshold });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, vis];
}

// ─── Scroll reveal wrapper ───────────────────────────────────────────────────
function RevealSection({ children, className = "", translate = 20, duration = 0.55 }) {
  const [ref, vis] = useInView();
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? "translateY(0)" : `translateY(${translate}px)`,
        transition: `opacity ${duration}s ease, transform ${duration}s ease`,
      }}
    >
      {children}
    </div>
  );
}

// ─── Animated counter ────────────────────────────────────────────────────────
function Counter({ to, prefix = "", suffix = "", duration = 1800 }) {
  const [val, setVal] = useState(0);
  const [ref, vis] = useInView();
  useEffect(() => {
    if (!vis) return;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(ease * to));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [vis, to, duration]);
  return <span ref={ref}>{prefix}{val.toLocaleString()}{suffix}</span>;
}

// ─── Animated grid background ────────────────────────────────────────────────
function GridBg() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <svg className="absolute inset-0 w-full h-full opacity-[0.04]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke={T.primary} strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
      </svg>
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 80% 60% at 50% 40%, transparent 30%, ${T.bg} 80%)` }}
      />
    </div>
  );
}

// ─── Hero dashboard mock ──────────────────────────────────────────────────────
function HeroDashboard() {
  return (
    <div className="relative">
      <div
        className="absolute -inset-4 rounded-[40px] opacity-30 blur-2xl"
        style={{ background: `radial-gradient(ellipse, ${T.primary} 0%, transparent 70%)` }}
      />

      <div className="relative rounded-[28px] border border-border bg-surface overflow-hidden shadow-[0_32px_80px_rgba(0,0,0,0.6)]">
        <div className="flex items-center gap-2 px-5 py-3.5 bg-bg border-b border-border">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-danger" />
            <div className="w-2.5 h-2.5 rounded-full bg-warn" />
            <div className="w-2.5 h-2.5 rounded-full bg-success" />
          </div>
          <div className="flex-1 h-[18px] bg-border rounded-full mx-4 flex items-center px-3 gap-2">
            <div className="w-2 h-2 rounded-full bg-success" />
            <div className="h-1.5 w-28 bg-border-hi rounded-full" />
          </div>
          <div className="w-16 h-[18px] bg-border rounded" />
        </div>

        <div className="relative">
          <img src={dashboard} alt="RetailIQ Dashboard" className="w-full block" />
          <div className="absolute inset-0 bg-gradient-to-t from-bg/60 via-transparent to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-deep/10 pointer-events-none" />
        </div>
      </div>

      {/* Floating Growth card */}
      <div
        className="absolute -top-6 -right-8 bg-surface/95 backdrop-blur border border-border rounded-2xl px-4 py-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
        style={{ animation: "floatA 3.5s ease-in-out infinite" }}
      >
        <div className="flex items-center gap-1.5 mb-1">
          <TrendingUp size={11} className="text-primary-hi" />
          <span className="text-primary-hi text-[10px] font-bold tracking-widest uppercase">Growth</span>
        </div>
        <p className="text-text-pri text-xl font-black">+24.8%</p>
        <p className="text-text-sec text-[10px] mt-0.5">Vs. Last Quarter</p>
      </div>

      {/* Floating Conversion card */}
      <div
        className="absolute -bottom-5 -left-6 bg-surface/95 backdrop-blur border border-border rounded-2xl px-4 py-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
        style={{ animation: "floatB 4s ease-in-out infinite 0.5s" }}
      >
        <div className="flex items-center gap-1.5 mb-2">
          <BarChart3 size={11} className="text-text-sec" />
          <span className="text-text-sec text-[10px] font-bold tracking-widest uppercase">Conversion</span>
        </div>
        <div className="flex items-end gap-1">
          {[28, 44, 36, 62, 50, 76, 58].map((h, i) => (
            <div
              key={i}
              className="w-3.5 rounded-t-sm bg-gradient-to-b from-primary to-deep"
              style={{ height: `${h * 0.45}px` }}
            />
          ))}
        </div>
      </div>

      {/* AI live badge */}
      <div
        className="absolute top-[42%] -left-10 bg-bg/90 backdrop-blur border border-border rounded-xl px-3 py-2 flex items-center gap-2 shadow-lg"
        style={{ animation: "floatC 5s ease-in-out infinite 1s" }}
      >
        <span
          className="w-2 h-2 rounded-full bg-primary"
          style={{ animation: "pulseDot 1.5s ease-in-out infinite" }}
        />
        <span className="text-text-pri text-[11px] font-semibold">AI analyzing…</span>
      </div>
    </div>
  );
}

// ─── Feature card with number ────────────────────────────────────────────────
function FeatureCard({ icon: Icon, title, desc, num, delay = 0 }) {
  const [ref, vis] = useInView();
  return (
    <div
      ref={ref}
      className="group relative bg-bg border border-border rounded-2xl p-7 overflow-hidden
        hover:border-primary/30 transition-all duration-500 cursor-default"
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? "translateY(0)" : "translateY(28px)",
        transition: `opacity 0.55s ${delay}ms, transform 0.55s ${delay}ms, border-color 0.3s`,
      }}
    >
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      <span className="absolute top-5 right-6 text-border text-5xl font-black leading-none select-none
        group-hover:text-border-hi transition-colors">
        {String(num).padStart(2, "0")}
      </span>
      <div className="w-12 h-12 rounded-xl bg-surface-mid group-hover:bg-primary/10 flex items-center justify-center mb-5
        transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(0,212,126,0.2)]">
        <Icon className="w-5 h-5 text-primary" strokeWidth={2} />
      </div>
      <h3 className="text-text-pri text-lg font-bold mb-2.5">{title}</h3>
      <p className="text-text-sec text-sm leading-relaxed">{desc}</p>
    </div>
  );
}

// ─── Stat block ──────────────────────────────────────────────────────────────
function StatBlock({ prefix, to, suffix, label, delay }) {
  const [ref, vis] = useInView();
  return (
    <div
      ref={ref}
      className="text-center"
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? "translateY(0)" : "translateY(20px)",
        transition: `opacity 0.5s ${delay}ms, transform 0.5s ${delay}ms`,
      }}
    >
      <p className="text-4xl font-black text-text-pri mb-1 tabular-nums">
        {vis && <Counter to={to} prefix={prefix} suffix={suffix} />}
      </p>
      <p className="text-text-sec text-sm">{label}</p>
    </div>
  );
}

// ─── How it works step ───────────────────────────────────────────────────────
function HowStep({ icon: Icon, step, title, desc, delay }) {
  const [ref, vis] = useInView();
  return (
    <div
      ref={ref}
      className="flex flex-col items-center text-center"
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? "translateY(0)" : "translateY(24px)",
        transition: `opacity 0.55s ${delay}ms, transform 0.55s ${delay}ms`,
      }}
    >
      <div className="relative mb-5">
        <div className="w-16 h-16 rounded-2xl bg-surface border border-border flex items-center justify-center
          shadow-[0_0_24px_rgba(0,212,126,0.08)]">
          <Icon className="w-7 h-7 text-primary" strokeWidth={1.5} />
        </div>
        <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-primary text-bg text-[11px] font-black flex items-center justify-center">
          {step}
        </span>
      </div>
      <h4 className="text-text-pri font-bold text-base mb-2">{title}</h4>
      <p className="text-text-sec text-sm leading-relaxed max-w-[200px]">{desc}</p>
    </div>
  );
}

// ─── Legal Modal (Privacy Policy & Terms of Service) ─────────────────────────
function LegalModal({ type, onClose }) {
  const isPrivacy = type === "privacy";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-surface border border-border p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)] max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-border">
          <h3 className="text-lg font-black text-text-pri">
            {isPrivacy ? "Privacy Policy" : "Terms of Service"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg bg-bg border border-border flex items-center justify-center text-text-sec hover:text-text-pri transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {isPrivacy ? (
          <div className="space-y-3 text-xs text-text-sec leading-relaxed">
            <p className="text-text-pri font-semibold">Last updated: December 2026</p>
            <p>
              RetailIQ is a web application for cleaning, analyzing, and forecasting retail datasets.
              We respect your privacy and collect only what is needed to run the app:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-text-pri">Authentication:</strong> Account sign-up and login are handled
                via Firebase Authentication. We store your email and display name to manage your workspace.
              </li>
              <li>
                <strong className="text-text-pri">Uploaded Datasets:</strong> CSV and Excel files you upload
                are stored in MongoDB strictly for your account&apos;s data cleaning, analytics, and forecasting features.
              </li>
              <li>
                <strong className="text-text-pri">Control &amp; Deletion:</strong> You can permanently delete
                any uploaded dataset and its associated records directly from the Upload page at any time.
              </li>
              <li>
                <strong className="text-text-pri">No Third-Party Sharing:</strong> We do not sell, rent, or
                share your uploaded datasets or personal information with third parties.
              </li>
            </ul>
            <p className="pt-2">
              Questions? Contact{" "}
              <a href="mailto:fatoobaniaz@gmail.com" className="text-primary hover:underline">
                fatoobaniaz@gmail.com
              </a>.
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-xs text-text-sec leading-relaxed">
            <p className="text-text-pri font-semibold">Last updated: December 2026</p>
            <p>By using RetailIQ, you agree to the following basic terms:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-text-pri">Data Ownership:</strong> You retain full ownership of any
                datasets you upload to your workspace. Only upload files you have the right to use.
              </li>
              <li>
                <strong className="text-text-pri">Forecasting Disclaimer:</strong> Sales forecasts and insights
                are generated statistically from historical data and are intended as informational estimates,
                not guaranteed financial outcomes.
              </li>
              <li>
                <strong className="text-text-pri">Acceptable Use:</strong> Do not upload malicious files or
                attempt to disrupt or bypass authentication on the service.
              </li>
              <li>
                <strong className="text-text-pri">Availability:</strong> RetailIQ is provided &quot;as is&quot;
                without warranties of uninterrupted availability.
              </li>
            </ul>
            <p className="pt-2">
              For support or inquiries, reach out to{" "}
              <a href="mailto:fatoobaniaz@gmail.com" className="text-primary hover:underline">
                fatoobaniaz@gmail.com
              </a>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────
export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [email, setEmail] = useState("");
  const [legalModal, setLegalModal] = useState(null); // "privacy" | "terms" | null

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);

  const navLinks = [
    { label: "Features", href: "#features" },
    { label: "How It Works", href: "#how-it-works" },
    { label: "Get Started", href: "#cta" },
  ];

  return (
    <div className="min-h-screen bg-bg text-text-pri font-sans overflow-x-hidden">
      <style>{`
        @keyframes floatA { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-10px)} }
        @keyframes floatB { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-7px)} }
        @keyframes floatC { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-13px)} }
        @keyframes pulseDot { 0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(0,212,126,0.4)} 50%{opacity:0.7;box-shadow:0 0 0 6px rgba(0,212,126,0)} }
        @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(28px)} to{opacity:1;transform:translateY(0)} }
        .hero-1 { animation: fadeUp 0.65s 0.05s ease forwards; opacity:0; }
        .hero-2 { animation: fadeUp 0.65s 0.18s ease forwards; opacity:0; }
        .hero-3 { animation: fadeUp 0.65s 0.30s ease forwards; opacity:0; }
        .hero-4 { animation: fadeUp 0.65s 0.42s ease forwards; opacity:0; }
        .hero-5 { animation: fadeUp 0.65s 0.54s ease forwards; opacity:0; }
        .hero-dash { animation: fadeUp 0.8s 0.3s ease forwards; opacity:0; }
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
        ::-webkit-scrollbar-thumb:hover{background:${T.borderHi}}
      `}</style>

      {/* ── Ambient glows ── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute -top-60 -left-60 w-[700px] h-[700px] rounded-full bg-deep/12 blur-[140px]" />
        <div className="absolute top-1/2 -right-40 w-[500px] h-[500px] rounded-full bg-primary/6 blur-[120px]" />
        <div className="absolute bottom-20 left-1/4 w-[400px] h-[300px] rounded-full bg-deep/8 blur-[100px]" />
      </div>

      {/* ── Navbar ── */}
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300
          ${scrolled ? "bg-bg/95 backdrop-blur-md border-b border-border/60 shadow-[0_4px_24px_rgba(0,0,0,0.3)]" : ""}`}
      >
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="RetailIQ" className="w-9 h-9 object-contain" />
            <Wordmark size="text-lg" />
          </Link>
          <div className="hidden md:flex items-center gap-8">
            {navLinks.map(l => (
              <a key={l.label} href={l.href} className="text-text-sec hover:text-text-pri text-sm font-semibold tracking-wide transition-colors">
                {l.label}
              </a>
            ))}
          </div>
          <div className="hidden md:flex items-center gap-4">
            <Link to="/login" className="text-text-sec hover:text-text-pri text-sm font-medium transition-colors">
              Login
            </Link>
            <Link
              to="/register"
              className="bg-primary hover:bg-primary-hi text-bg text-sm font-black px-5 py-2.5 rounded-full
                transition-all duration-200 shadow-lg shadow-primary/25 hover:shadow-primary/40 flex items-center gap-1.5 group"
            >
              Get Started
              <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
          <button className="md:hidden text-text-sec" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
              {menuOpen
                ? <><line x1="4" y1="4" x2="18" y2="18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <line x1="18" y1="4" x2="4" y2="18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>
                : <><line x1="3" y1="6" x2="19" y2="6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <line x1="3" y1="11" x2="19" y2="11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <line x1="3" y1="16" x2="19" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>}
            </svg>
          </button>
        </div>
        {menuOpen && (
          <div className="md:hidden bg-surface border-t border-border px-6 py-4 flex flex-col gap-4">
            {navLinks.map(l => (
              <a key={l.label} href={l.href} onClick={() => setMenuOpen(false)} className="text-text-sec hover:text-text-pri text-sm font-medium">
                {l.label}
              </a>
            ))}
            <Link to="/login" className="text-text-sec hover:text-text-pri text-sm font-medium">Login</Link>
            <Link to="/register" className="bg-primary text-bg text-sm font-black px-4 py-2.5 rounded-full text-center">
              Get Started
            </Link>
          </div>
        )}
      </nav>

      {/* ══ HERO ══ */}
      <section className="relative pt-32 pb-28 px-6 max-w-7xl mx-auto">
        <GridBg />
        <div className="flex flex-col lg:flex-row items-center gap-16 relative z-10">

          {/* Left */}
          <div className="flex-1 max-w-[560px]">
            <div className="hero-1 inline-flex items-center gap-2.5 bg-primary/10 border border-primary/25 rounded-full px-4 py-2 mb-7">
              <Sparkles size={14} className="text-primary" strokeWidth={1.5} />
              <span className="text-primary text-xs font-bold tracking-[0.12em] uppercase">Next-Gen AI Forecasting</span>
              <span className="w-1.5 h-1.5 rounded-full bg-primary" style={{ animation: "pulseDot 2s ease-in-out infinite" }} />
            </div>

            <h1 className="hero-2 text-[52px] lg:text-[60px] font-black leading-[1.04] tracking-[-0.025em] mb-6">
              <span className="text-text-pri">Transform Retail</span><br />
              <span className="text-text-pri">Data Into </span>
              <span className="relative inline-block">
                <span
                  className="bg-gradient-to-r from-primary via-primary-hi to-deep bg-clip-text text-transparent"
                  style={{ backgroundSize: "200%", animation: "shimmer 4s linear infinite" }}
                >
                  Intelligent
                </span>
                <span className="absolute -bottom-1 left-0 right-0 h-[3px] rounded-full bg-gradient-to-r from-primary to-transparent" />
              </span><br />
              <span className="text-text-pri">Business Decisions</span>
            </h1>

            <p className="hero-3 text-text-sec text-lg leading-[1.75] mb-9 max-w-[460px]">
              Harness neural-network analytics to predict trends, optimize inventory, and skyrocket retail performance with light-speed insights.
            </p>

            <div className="hero-4 flex flex-wrap gap-4">
              <Link
                to="/register"
                className="inline-flex items-center gap-2.5 bg-primary hover:bg-primary-hi text-bg font-black px-8 py-4 rounded-2xl
                  transition-all duration-200 shadow-[0_4px_24px_rgba(0,212,126,0.3)] hover:shadow-[0_4px_36px_rgba(0,212,126,0.45)]
                  hover:-translate-y-0.5 group text-[15px]"
              >
                Start Free Trial
                <ArrowRight size={17} className="group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2.5 bg-transparent border border-border hover:border-primary/40
                  hover:bg-surface text-text-pri font-semibold px-8 py-4 rounded-2xl transition-all duration-200 text-[15px]"
              >
                View Demo
              </a>
            </div>

            <div className="hero-5 flex items-center gap-5 mt-9 pt-9 border-t border-border">
              <div className="flex -space-x-2">
                {[T.primary, T.deep, T.success, T.teal].map((c, i) => (
                  <div
                    key={i}
                    className="w-8 h-8 rounded-full border-2 border-bg flex items-center justify-center text-[10px] font-bold text-text-pri"
                    style={{ background: c, zIndex: 4 - i }}
                  >
                    {["JK", "AM", "SR", "TR"][i]}
                  </div>
                ))}
              </div>
              <div>
                <div className="flex gap-0.5 mb-1">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} width="12" height="12" viewBox="0 0 12 12" fill={T.primary}>
                      <path d="M6 1l1.35 2.73 3.01.44-2.18 2.12.51 3-2.69-1.42L3.31 9.3l.51-3L1.64 4.17l3.01-.44z" />
                    </svg>
                  ))}
                </div>
                <p className="text-text-sec text-xs"><span className="text-text-pri font-semibold">2,400+</span> retail teams trust RetailIQ</p>
              </div>
            </div>
          </div>

          {/* Right — dashboard */}
          <div className="hero-dash flex-1 w-full lg:-mt-20">
            <HeroDashboard />
          </div>
        </div>
      </section>

      {/* ══ STATS BAND ══ */}
      <section className="border-y border-border bg-bg-deep py-14 px-6">
        <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          <StatBlock prefix="" to={2400} suffix="+" label="Retail Teams" delay={0} />
          <StatBlock prefix="$" to={4800} suffix="M+" label="Revenue Analyzed" delay={100} />
          <StatBlock prefix="" to={99} suffix=".2%" label="Forecast Accuracy" delay={200} />
          <StatBlock prefix="" to={48} suffix="ms" label="Avg. Insight Latency" delay={300} />
        </div>
      </section>

      {/* ══ FEATURES ══ */}
      <section id="features" className="py-28 px-6 max-w-7xl mx-auto">
        <RevealSection className="text-center mb-16">
          <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-full px-4 py-1.5 mb-5">
            <Zap size={12} className="text-primary" />
            <span className="text-primary text-[11px] font-bold tracking-widest uppercase">Core Capabilities</span>
          </div>
          <h2 className="text-4xl font-black text-text-pri mb-4 tracking-tight">Powerful Features for Modern Retail</h2>
          <p className="text-text-sec text-lg max-w-xl mx-auto leading-relaxed">
            Advanced ML models delivering actionable intelligence that drives measurable results.
          </p>
        </RevealSection>

        <div className="grid md:grid-cols-3 gap-5">
          <FeatureCard
            num={1}
            delay={0}
            icon={Brain}
            title="AI Predictions"
            desc="Anticipate customer demand and seasonal shifts with 99.2% accuracy using our proprietary deep-learning engine."
          />
          <FeatureCard
            num={2}
            delay={100}
            icon={LayoutGrid}
            title="Smart Analytics"
            desc="Connect omnichannel data into a single source of truth with automated mapping, cleaning, and visualization."
          />
          <FeatureCard
            num={3}
            delay={200}
            icon={BellRing}
            title="Automated Insights"
            desc="Real-time push notifications when our AI detects anomalies or high-probability revenue opportunities."
          />
        </div>
      </section>

      {/* ══ HOW IT WORKS ══ */}
      <section id="how-it-works" className="py-28 px-6 bg-bg-deep border-y border-border">
        <div className="max-w-5xl mx-auto">
          <RevealSection translate={0} className="text-center mb-16">
            <h2 className="text-4xl font-black text-text-pri mb-4 tracking-tight">Up and Running in Minutes</h2>
            <p className="text-text-sec text-lg max-w-lg mx-auto">No code. No data scientists. Just upload your CSV and go.</p>
          </RevealSection>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 relative">
            <div className="hidden md:block absolute top-8 left-[12.5%] right-[12.5%] h-px bg-gradient-to-r from-transparent via-border to-transparent" />
            <HowStep icon={Upload} step={1} title="Upload Your Data" desc="Drag & drop CSV or Excel files — any format works" delay={0} />
            <HowStep icon={Wand2} step={2} title="Auto Clean" desc="AI detects and fixes missing values & duplicates instantly" delay={120} />
            <HowStep icon={LineChart} step={3} title="Visualize & Forecast" desc="Interactive charts and ML-powered sales predictions" delay={240} />
            <HowStep icon={CheckCircle2} step={4} title="Act on Insights" desc="Plain-English AI recommendations delivered in real time" delay={360} />
          </div>
        </div>
      </section>

      {/* ══ CTA BAND ══ */}
      <section id="cta" className="py-28 px-6">
        <RevealSection translate={28} duration={0.65} className="max-w-3xl mx-auto text-center">
          <div className="relative inline-block mb-8">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center mx-auto
              shadow-[0_0_48px_rgba(0,212,126,0.2)]">
              <img src={logo} alt="RetailIQ" className="w-12 h-12 object-contain" />
            </div>
          </div>
          <h2 className="text-5xl font-black text-text-pri mb-5 tracking-tight leading-[1.05]">
            Start making smarter<br />
            <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">retail decisions today</span>
          </h2>
          <p className="text-text-sec text-lg mb-10 max-w-xl mx-auto leading-relaxed">
            Join 2,400+ retail teams using RetailIQ to predict, optimize, and grow. Free trial. No credit card required.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-8">
            <div className="flex gap-2 w-full sm:w-auto">
              <input
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="flex-1 sm:w-72 bg-surface border border-border rounded-xl px-4 py-3.5 text-sm text-text-pri
                  placeholder-text-mut focus:outline-none focus:border-primary/50 transition-colors"
              />
              <Link
                to="/register"
                className="bg-primary hover:bg-primary-hi text-bg font-black px-6 py-3.5 rounded-xl
                  transition-all duration-200 shadow-lg shadow-primary/25 flex items-center gap-2 group whitespace-nowrap text-sm"
              >
                Get Started Free
                <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          </div>
          <div className="flex items-center justify-center gap-6 text-text-sec text-xs">
            {["No credit card required", "14-day free trial", "Cancel anytime"].map(t => (
              <span key={t} className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-primary" />
                {t}
              </span>
            ))}
          </div>
        </RevealSection>
      </section>

      {/* ══ FOOTER ══ */}
      <footer className="border-t border-border bg-bg-deep py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <img src={logo} alt="RetailIQ" className="w-8 h-8 object-contain" />
                <Wordmark size="text-base" />
              </div>
              <p className="text-text-sec text-sm leading-relaxed max-w-[200px]">
                Leading the future of retail with AI and data-driven strategy.
              </p>
              <div className="flex gap-3 mt-5">
                {/* Email */}
                <a
                  href="mailto:fatoobaniaz@gmail.com"
                  title="Email fatoobaniaz@gmail.com"
                  aria-label="Email creator"
                  className="w-8 h-8 rounded-lg bg-surface border border-border hover:border-border-hi flex items-center justify-center text-text-sec hover:text-text-pri transition-colors"
                >
                  <Mail size={14} />
                </a>
                {/* LinkedIn */}
                <a
                  href="https://www.linkedin.com/in/fatooba-rind/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Connect on LinkedIn"
                  aria-label="LinkedIn profile"
                  className="w-8 h-8 rounded-lg bg-surface border border-border hover:border-border-hi flex items-center justify-center text-text-sec hover:text-text-pri transition-colors"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-2-2 2 2 0 00-2 2v7h-4v-7a6 6 0 016-6zM2 9h4v12H2z" />
                    <circle cx="4" cy="4" r="2" />
                  </svg>
                </a>
              </div>
            </div>

            {/* Platform links */}
            <div>
              <p className="text-text-pri text-[11px] font-bold tracking-[0.1em] uppercase mb-4">Platform</p>
              <ul className="space-y-3">
                {[
                  { label: "Analytics Engine", to: "/analytics" },
                  { label: "Forecasting Tool", to: "/forecasting" },
                  { label: "Data Upload", to: "/upload" },
                  { label: "Data Cleaning", to: "/cleaning" },
                ].map(l => (
                  <li key={l.label}>
                    <Link to={l.to} className="text-text-sec text-sm hover:text-text-pri transition-colors flex items-center gap-1.5 group">
                      <ChevronRight size={11} className="opacity-0 group-hover:opacity-100 text-primary -ml-3 group-hover:ml-0 transition-all duration-200" />
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Connect / Info links */}
            <div>
              <p className="text-text-pri text-[11px] font-bold tracking-[0.1em] uppercase mb-4">Connect</p>
              <ul className="space-y-3">
                <li>
                  <a href="#features" className="text-text-sec text-sm hover:text-text-pri transition-colors flex items-center gap-1.5 group">
                    <ChevronRight size={11} className="opacity-0 group-hover:opacity-100 text-primary -ml-3 group-hover:ml-0 transition-all duration-200" />
                    Features
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="text-text-sec text-sm hover:text-text-pri transition-colors flex items-center gap-1.5 group">
                    <ChevronRight size={11} className="opacity-0 group-hover:opacity-100 text-primary -ml-3 group-hover:ml-0 transition-all duration-200" />
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.linkedin.com/in/fatooba-rind/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-sec text-sm hover:text-text-pri transition-colors flex items-center gap-1.5 group"
                  >
                    <ChevronRight size={11} className="opacity-0 group-hover:opacity-100 text-primary -ml-3 group-hover:ml-0 transition-all duration-200" />
                    LinkedIn
                  </a>
                </li>
                <li>
                  <a
                    href="mailto:fatoobaniaz@gmail.com"
                    className="text-text-sec text-sm hover:text-text-pri transition-colors flex items-center gap-1.5 group"
                  >
                    <ChevronRight size={11} className="opacity-0 group-hover:opacity-100 text-primary -ml-3 group-hover:ml-0 transition-all duration-200" />
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            {/* Newsletter */}
            <div>
              <p className="text-text-pri text-[11px] font-bold tracking-[0.1em] uppercase mb-4">Newsletter</p>
              <p className="text-text-sec text-sm mb-4 leading-relaxed">Stay updated with the latest in retail tech.</p>
              <div className="flex gap-2">
                <input
                  type="email"
                  placeholder="Email address"
                  className="flex-1 bg-bg border border-border rounded-lg px-3 py-2.5 text-sm text-text-pri
                    placeholder-text-mut focus:outline-none focus:border-primary/40 transition-colors min-w-0"
                />
                <button
                  type="button"
                  aria-label="Subscribe"
                  className="bg-primary hover:bg-primary-hi px-3.5 py-2.5 rounded-lg transition-all flex-shrink-0"
                >
                  <ArrowRight size={15} className="text-bg" />
                </button>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-7 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-text-mut text-sm">© 2026 RetailIQ Analytics. All rights reserved.</p>
            <div className="flex gap-5">
              <button
                type="button"
                onClick={() => setLegalModal("privacy")}
                className="text-text-mut text-xs hover:text-text-sec transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModal("terms")}
                className="text-text-mut text-xs hover:text-text-sec transition-colors"
              >
                Terms of Service
              </button>
              <a
                href="mailto:fatoobaniaz@gmail.com"
                className="text-text-mut text-xs hover:text-text-sec transition-colors"
              >
                Support
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Privacy / Terms Modal */}
      {legalModal && (
        <LegalModal type={legalModal} onClose={() => setLegalModal(null)} />
      )}
    </div>
  );
}