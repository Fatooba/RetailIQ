import { useState, useEffect } from "react";
import {
  Eye, EyeOff, Mail, Lock, User, Building2,
  ArrowRight, Sparkles, CheckCircle2, Phone, AlertCircle
} from "lucide-react";
import logo from "../assets/RetailIQ-Logo-Just.png";
import { Link, useNavigate } from "react-router-dom";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "../firebase.js";
import { finishSignIn, signInError } from "../services/auth";
import { T } from "../theme/tokens";

// ── Wordmark ──────────────────────────────────────────────────────────────────
function Wordmark({ size = "text-xl" }) {
  return (
    <span className={`font-black tracking-tight ${size}`}>
      <span className="text-text-pri">Retail</span>
      <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">IQ</span>
    </span>
  );
}

// ── Animated chart left panel (same as Login) ─────────────────────────────────
function AnimatedChart() {
  return (
    <svg
      className="absolute inset-0 w-full h-full"
      viewBox="0 0 600 500"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="a1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={T.primary} stopOpacity="0.18" />
          <stop offset="100%" stopColor={T.primary} stopOpacity="0" />
        </linearGradient>
        <linearGradient id="a2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={T.deep} stopOpacity="0.2" />
          <stop offset="100%" stopColor={T.deep} stopOpacity="0" />
        </linearGradient>
        <linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={T.primary} stopOpacity="0.5" />
          <stop offset="100%" stopColor={T.deep} stopOpacity="0.25" />
        </linearGradient>
        <filter id="glow2">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {[80, 160, 240, 320, 400].map(y => (
        <line key={y} x1="0" y1={y} x2="600" y2={y} stroke={T.border} strokeWidth="0.5" strokeDasharray="4 8" />
      ))}
      {[100, 200, 300, 400, 500].map(x => (
        <line key={x} x1={x} y1="0" x2={x} y2="500" stroke={T.border} strokeWidth="0.5" strokeDasharray="4 8" />
      ))}
      {[[30,260],[90,190],[150,310],[210,220],[270,130],[330,260],[390,170],[450,100],[510,200],[570,80]].map(([x, y], i) => (
        <rect key={i} x={x - 18} y={y} width="36" height={500 - y} rx="4" fill="url(#bg1)" opacity="0.45">
          <animate attributeName="y" from="500" to={y} dur={`${0.6 + i * 0.07}s`} begin={`${i * 0.05}s`} fill="freeze" />
          <animate attributeName="height" from="0" to={500 - y} dur={`${0.6 + i * 0.07}s`} begin={`${i * 0.05}s`} fill="freeze" />
        </rect>
      ))}
      <path
        d="M30,260 C60,220 80,205 90,190 C110,170 130,325 150,310 C170,295 195,230 210,220 C230,208 255,145 270,130 C290,115 315,275 330,260 C350,245 375,178 390,170 C410,162 435,115 450,100 C470,85 495,208 510,200 C530,192 555,88 570,80"
        fill="none"
        stroke={T.primary}
        strokeWidth="2.5"
        strokeLinecap="round"
        filter="url(#glow2)"
        opacity="0.85"
      >
        <animate attributeName="stroke-dasharray" from="0,2500" to="2500,0" dur="2s" fill="freeze" />
      </path>
      <path
        d="M30,260 C60,220 80,205 90,190 C110,170 130,325 150,310 C170,295 195,230 210,220 C230,208 255,145 270,130 C290,115 315,275 330,260 C350,245 375,178 390,170 C410,162 435,115 450,100 C470,85 495,208 510,200 C530,192 555,88 570,80 L570,500 L30,500 Z"
        fill="url(#a1)"
        opacity="0.8"
      />
      <path
        d="M30,340 C60,315 90,340 120,330 C150,318 170,290 190,320 C220,345 250,260 280,240 C310,222 330,340 360,325 C390,310 415,270 445,255 C470,242 498,290 525,278 C548,266 562,190 580,170"
        fill="none"
        stroke={T.deep}
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.55"
      >
        <animate attributeName="stroke-dasharray" from="0,2500" to="2500,0" dur="2.5s" begin="0.3s" fill="freeze" />
      </path>
      {[[30,260],[90,190],[150,310],[210,220],[270,130],[330,260],[390,170],[450,100],[510,200],[570,80]].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="5" fill={T.primary} opacity="0.12">
            <animate attributeName="r" values="3;7;3" dur="3s" begin={`${i * 0.3}s`} repeatCount="indefinite" />
          </circle>
          <circle cx={x} cy={y} r="2.5" fill={T.primary} />
        </g>
      ))}
    </svg>
  );
}

// ── Input field ───────────────────────────────────────────────────────────────
function InputField({ label, type = "text", placeholder, value, onChange, icon: Icon, rightEl, hint, error }) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      {label && (
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[11px] font-bold tracking-[0.1em] uppercase text-text-sec">{label}</label>
          {hint}
        </div>
      )}
      <div className="relative group">
        {/* Animated gradient border on focus */}
        <div
          className={`absolute -inset-[1px] rounded-xl transition-all duration-300 ${focused ? "opacity-100" : "opacity-0"}`}
          style={{
            background: `linear-gradient(135deg, ${T.primary}, ${T.deep}, ${T.primary})`,
            backgroundSize: "200%",
            animation: focused ? "borderSpin 3s linear infinite" : "none",
          }}
        />
        <div className="relative flex items-center bg-bg rounded-xl border border-transparent overflow-hidden">
          <div className="pl-4 flex-shrink-0">
            <Icon size={14} className={`transition-colors duration-200 ${focused ? "text-primary" : "text-text-mut"}`} />
          </div>
          <input
            type={type}
            placeholder={placeholder}
            value={value}
            onChange={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="flex-1 bg-transparent px-3 py-3 text-sm text-text-pri placeholder-text-mut/70 focus:outline-none"
          />
          {rightEl && <div className="pr-3">{rightEl}</div>}
        </div>
        {!focused && (
          <div
            className={`absolute inset-0 rounded-xl border pointer-events-none transition-colors duration-200
              ${error ? "border-danger/60" : "border-border group-hover:border-border-hi"}`}
          />
        )}
      </div>
      {error && <p className="text-danger text-[10px] mt-1 flex items-center gap-1"><span>⚠</span>{error}</p>}
    </div>
  );
}

// ── Password strength indicator ───────────────────────────────────────────────
function PasswordStrength({ password }) {
  const checks = [
    { label: "8+ characters", pass: password.length >= 8 },
    { label: "Uppercase letter", pass: /[A-Z]/.test(password) },
    { label: "Number", pass: /[0-9]/.test(password) },
    { label: "Special character", pass: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter(c => c.pass).length;
  const colors = [T.danger, T.warn, T.success, T.primary];
  const labels = ["Weak", "Fair", "Good", "Strong"];

  if (!password) return null;
  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1.5">
        {[0, 1, 2, 3].map(i => (
          <div
            key={i}
            className="flex-1 h-1 rounded-full transition-all duration-400"
            style={{ background: i < score ? colors[score - 1] : T.border }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-bold" style={{ color: score > 0 ? colors[score - 1] : T.textMut }}>
          {score > 0 ? labels[score - 1] : ""}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {checks.map(c => (
          <div key={c.label} className="flex items-center gap-1.5">
            <span
              className={`w-3 h-3 rounded-full flex items-center justify-center flex-shrink-0 transition-colors
                ${c.pass ? "bg-primary/20" : "bg-border"}`}
            >
              {c.pass && <span className="text-primary text-[8px]">✓</span>}
            </span>
            <span className={`text-[10px] transition-colors ${c.pass ? "text-text-sec" : "text-text-mut"}`}>
              {c.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Step indicator ────────────────────────────────────────────────────────────
function StepDots({ current, total }) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`rounded-full transition-all duration-300
            ${i < current ? "w-4 h-1.5 bg-primary" :
              i === current ? "w-6 h-1.5 bg-primary" :
              "w-1.5 h-1.5 bg-border"}`}
        />
      ))}
    </div>
  );
}

// ── Feature pill for left panel ───────────────────────────────────────────────
function FeaturePill({ text, delay }) {
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVis(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return (
    <div
      className="flex items-center gap-2 transition-all duration-700"
      style={{ opacity: vis ? 1 : 0, transform: vis ? "translateX(0)" : "translateX(-16px)" }}
    >
      <div className="w-4 h-4 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
        <CheckCircle2 size={10} className="text-primary" />
      </div>
      <span className="text-text-sec text-sm">{text}</span>
    </div>
  );
}

// ── Main Register Page ────────────────────────────────────────────────────────
export default function RegisterPage() {
  const [step, setStep] = useState(0); // 0 = account info, 1 = business info
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const navigate = useNavigate();

  const handleGoogleSignup = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    setGoogleError("");
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await finishSignIn(result.user);
      navigate("/upload");
    } catch (error) {
      setGoogleError(signInError(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const [form, setForm] = useState({
    firstName: "", lastName: "", email: "",
    password: "", confirmPassword: "",
    company: "", phone: "", role: "",
    agree: false,
  });
  const [errors, setErrors] = useState({});

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const validateStep0 = () => {
    const errs = {};
    if (!form.firstName.trim()) errs.firstName = "First name required";
    if (!form.email.includes("@")) errs.email = "Valid email required";
    if (form.password.length < 8) errs.password = "Min 8 characters";
    if (form.password !== form.confirmPassword) errs.confirmPassword = "Passwords don't match";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep1 = () => {
    const errs = {};
    if (!form.company.trim()) errs.company = "Company name required";
    if (!form.agree) errs.agree = "You must agree to continue";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (step === 0 && validateStep0()) setStep(1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validateStep1()) return;
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setSuccess(true);
      setTimeout(() => {
        navigate("/upload");
      }, 3000);
    }, 2000);
  };

  const roles = ["Store Owner", "Retail Manager", "Data Analyst", "Operations Lead", "C-Suite / Executive", "Other"];

  return (
    <div className="min-h-screen bg-bg flex overflow-hidden">
      <style>{`
        @keyframes borderSpin { 0%{background-position:0% 50%} 50%{background-position:100% 50%} 100%{background-position:0% 50%} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideLeft { from{opacity:0;transform:translateX(20px)} to{opacity:1;transform:translateX(0)} }
        @keyframes checkmark { from{stroke-dashoffset:50} to{stroke-dashoffset:0} }
        @keyframes pulseDot { 0%,100%{box-shadow:0 0 0 0 rgba(0,212,126,0.5)} 50%{box-shadow:0 0 0 6px rgba(0,212,126,0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .fade-1{animation:fadeUp 0.55s 0.05s ease forwards;opacity:0}
        .fade-2{animation:fadeUp 0.55s 0.12s ease forwards;opacity:0}
        .fade-3{animation:fadeUp 0.55s 0.19s ease forwards;opacity:0}
        .fade-4{animation:fadeUp 0.55s 0.26s ease forwards;opacity:0}
        .fade-5{animation:fadeUp 0.55s 0.33s ease forwards;opacity:0}
        .fade-6{animation:fadeUp 0.55s 0.40s ease forwards;opacity:0}
        .slide-in{animation:slideLeft 0.4s ease forwards}
      `}</style>

      {/* ══ LEFT PANEL ══ */}
      <div className="hidden lg:flex flex-col w-[48%] relative overflow-hidden bg-bg-deep flex-shrink-0">
        <div className="absolute inset-0"><AnimatedChart /></div>
        <div className="absolute inset-0 bg-gradient-to-t from-bg-deep via-bg-deep/30 to-transparent" />
        <div className="absolute top-0 bottom-0 right-0 w-28 bg-gradient-to-r from-transparent to-bg" />

        {/* Logo */}
        <Link to="/" className="relative z-10 p-8 flex items-center gap-2 w-fit" style={{ animation: "fadeUp 0.5s ease forwards" }}>
          <img src={logo} alt="RetailIQ" className="w-9 h-9 object-contain" />
          <Wordmark size="text-xl" />
        </Link>

        {/* Center content */}
        <div className="relative z-10 flex-1 flex flex-col justify-center px-10 pb-10">
          <div style={{ opacity: 0, animation: "fadeUp 0.6s 0.3s ease forwards" }}>
            <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/25 rounded-full px-3 py-1.5 mb-5">
              <Sparkles size={12} className="text-primary" />
              <span className="text-primary text-[11px] font-bold tracking-widest uppercase">Start for free</span>
            </div>
            <h2 className="text-[32px] font-black text-text-pri leading-[1.1] tracking-tight mb-3">
              Join 2,400+<br />
              <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">
                retail teams
              </span><br />
              already winning
            </h2>
            <p className="text-text-sec text-sm leading-relaxed max-w-[280px] mb-8">
              Upload your data, clean it in seconds, and get AI-powered insights that drive real decisions.
            </p>
            <div className="space-y-3">
              {[
                { text: "Free 14-day trial, no credit card needed", delay: 500 },
                { text: "Upload CSV or Excel in under 60 seconds", delay: 650 },
                { text: "AI cleans and analyzes your data instantly", delay: 800 },
                { text: "99.2% forecast accuracy on retail data", delay: 950 },
                { text: "Cancel anytime, no questions asked", delay: 1100 },
              ].map(f => <FeaturePill key={f.text} {...f} />)}
            </div>
          </div>
        </div>

        {/* Bottom social proof */}
        <div className="relative z-10 px-10 pb-8" style={{ opacity: 0, animation: "fadeUp 0.6s 0.7s ease forwards" }}>
          <div className="border-t border-border pt-6 flex items-center gap-4">
            <div className="flex -space-x-2">
              {[T.primary, T.deep, T.success, T.teal, T.surfaceMid].map((c, i) => (
                <div
                  key={i}
                  className="w-8 h-8 rounded-full border-2 border-bg-deep flex items-center justify-center text-[10px] font-black text-text-pri"
                  style={{ background: c }}
                >
                  {["J", "M", "S", "A", "T"][i]}
                </div>
              ))}
            </div>
            <div>
              <div className="flex gap-0.5 mb-0.5">
                {[...Array(5)].map((_, i) => (
                  <svg key={i} width="11" height="11" viewBox="0 0 12 12" fill={T.primary}>
                    <path d="M6 1l1.35 2.73 3.01.44-2.18 2.12.51 3-2.69-1.42L3.31 9.3l.51-3L1.64 4.17l3.01-.44z" />
                  </svg>
                ))}
              </div>
              <p className="text-text-sec text-xs">"Best decision we made this quarter."</p>
            </div>
          </div>
        </div>
      </div>

      {/* ══ RIGHT PANEL ══ */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 py-10 relative bg-bg overflow-y-auto">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-primary/5 blur-[100px] pointer-events-none" />

        <div className="w-full max-w-[420px] relative z-10">

          {!success ? (
            <>
              {/* Header */}
              <div className="flex flex-col items-center mb-7 fade-1">
                <Link to="/" className="relative mb-4">
                  <div className="absolute inset-0 rounded-full bg-primary/15 blur-xl scale-150" />
                  <img src={logo} alt="RetailIQ" className="relative w-12 h-12 object-contain" />
                </Link>
                <h1 className="text-[26px] font-black text-text-pri tracking-tight mb-1">Create your account</h1>
                <p className="text-text-sec text-sm text-center">Free 14-day trial · No credit card required</p>
              </div>

              {/* Step indicator */}
              <div className="flex items-center justify-between mb-6 fade-2">
                <StepDots current={step} total={2} />
                <span className="text-text-mut text-xs font-semibold">
                  Step {step + 1} of 2 — {step === 0 ? "Your Info" : "Business Info"}
                </span>
              </div>

              {/* ── STEP 0: Account Info ── */}
              {step === 0 && (
                <div className="space-y-4">
                  {googleError && (
                    <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-3 text-danger text-xs">
                      <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                      <span>{googleError}</span>
                    </div>
                  )}

                  {/* Google shortcut — top of form */}
                  <div className="fade-2">
                    <button
                      type="button"
                      disabled={googleLoading}
                      onClick={handleGoogleSignup}
                      className="w-full bg-bg border border-border hover:border-border-hi hover:bg-surface
                        text-text-pri font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-3 text-sm relative overflow-hidden group"
                    >
                      <div className="absolute inset-0 translate-x-[-100%] group-hover:translate-x-[100%] bg-gradient-to-r from-transparent via-white/5 to-transparent transition-transform duration-500" />
                      {googleLoading ? (
                        <svg className="w-4 h-4 text-text-pri" style={{ animation: "spin 0.8s linear infinite" }} viewBox="0 0 24 24" fill="none">
                          <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.2)" strokeWidth="3" />
                          <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                        </svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                        </svg>
                      )}
                      Continue with Google
                    </button>
                  </div>

                  {/* Divider */}
                  <div className="fade-3 flex items-center gap-3">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-text-mut text-[10px] tracking-[0.14em] uppercase font-semibold">or with email</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>

                  {/* Name row */}
                  <div className="fade-3 grid grid-cols-2 gap-3">
                    <InputField
                      label="First name"
                      placeholder="Alex"
                      value={form.firstName}
                      onChange={set("firstName")}
                      icon={User}
                      error={errors.firstName}
                    />
                    <InputField
                      label="Last name"
                      placeholder="Rahman"
                      value={form.lastName}
                      onChange={set("lastName")}
                      icon={User}
                      error={errors.lastName}
                    />
                  </div>

                  <div className="fade-4">
                    <InputField
                      label="Work email"
                      type="email"
                      placeholder="name@company.com"
                      value={form.email}
                      onChange={set("email")}
                      icon={Mail}
                      error={errors.email}
                    />
                  </div>

                  <div className="fade-5">
                    <InputField
                      label="Password"
                      type={showPw ? "text" : "password"}
                      placeholder="Create a strong password"
                      value={form.password}
                      onChange={set("password")}
                      icon={Lock}
                      error={errors.password}
                      rightEl={
                        <button
                          type="button"
                          onClick={() => setShowPw(!showPw)}
                          className="text-text-mut hover:text-text-sec transition-colors"
                        >
                          {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      }
                    />
                    <PasswordStrength password={form.password} />
                  </div>

                  <div className="fade-5">
                    <InputField
                      label="Confirm password"
                      type={showConfirmPw ? "text" : "password"}
                      placeholder="Repeat your password"
                      value={form.confirmPassword}
                      onChange={set("confirmPassword")}
                      icon={Lock}
                      error={errors.confirmPassword}
                      rightEl={
                        <button
                          type="button"
                          onClick={() => setShowConfirmPw(!showConfirmPw)}
                          className="text-text-mut hover:text-text-sec transition-colors"
                        >
                          {showConfirmPw ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      }
                    />
                  </div>

                  <div className="fade-6 pt-1">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="w-full relative overflow-hidden group bg-primary hover:bg-primary-hi text-bg
                        font-black text-sm py-3.5 rounded-xl transition-all duration-200
                        shadow-[0_4px_24px_rgba(0,212,126,0.25)] hover:shadow-[0_4px_32px_rgba(0,212,126,0.4)]
                        flex items-center justify-center gap-2 hover:-translate-y-0.5"
                    >
                      <div className="absolute inset-0 translate-x-[-100%] group-hover:translate-x-[100%] bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500" />
                      Continue
                      <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              )}

              {/* ── STEP 1: Business Info ── */}
              {step === 1 && (
                <div className="space-y-4 slide-in">
                  <div>
                    <InputField
                      label="Company name"
                      placeholder="Acme Retail Co."
                      value={form.company}
                      onChange={set("company")}
                      icon={Building2}
                      error={errors.company}
                    />
                  </div>

                  <div>
                    <InputField
                      label="Phone number (optional)"
                      type="tel"
                      placeholder="+1 (555) 000-0000"
                      value={form.phone}
                      onChange={set("phone")}
                      icon={Phone}
                    />
                  </div>

                  {/* Role selector */}
                  <div>
                    <p className="text-[11px] font-bold tracking-[0.1em] uppercase text-text-sec mb-1.5">Your role</p>
                    <div className="grid grid-cols-2 gap-2">
                      {roles.map(r => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, role: r }))}
                          className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-all duration-200 border
                            ${form.role === r
                              ? "bg-primary/10 border-primary/40 text-primary"
                              : "bg-bg border-border text-text-sec hover:border-border-hi hover:text-text-pri"}`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Terms checkbox */}
                  <div>
                    <div
                      className="flex items-start gap-3 cursor-pointer group"
                      onClick={() => setForm(f => ({ ...f, agree: !f.agree }))}
                    >
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 mt-0.5 transition-all duration-200
                          ${form.agree ? "bg-primary border-primary shadow-[0_0_12px_rgba(0,212,126,0.3)]" : "bg-bg border-border group-hover:border-border-hi"}`}
                      >
                        {form.agree && (
                          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                            <path d="M1 4L3.5 6.5L9 1" stroke={T.bg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </div>
                      <p className="text-text-sec text-xs leading-relaxed select-none">
                        I agree to RetailIQ's{" "}
                        <a href="#" className="text-primary hover:text-primary-hi underline underline-offset-2 transition-colors" onClick={e => e.stopPropagation()}>
                          Terms of Service
                        </a>{" "}
                        and{" "}
                        <a href="#" className="text-primary hover:text-primary-hi underline underline-offset-2 transition-colors" onClick={e => e.stopPropagation()}>
                          Privacy Policy
                        </a>
                      </p>
                    </div>
                    {errors.agree && <p className="text-danger text-[10px] mt-1 ml-8">⚠ {errors.agree}</p>}
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(0)}
                      className="flex-1 bg-transparent border border-border hover:border-border-hi text-text-sec hover:text-text-pri
                        font-semibold py-3.5 rounded-xl transition-all duration-200 text-sm"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={loading}
                      className="flex-[2] relative overflow-hidden group bg-primary hover:bg-primary-hi disabled:opacity-70
                        text-bg font-black py-3.5 rounded-xl transition-all duration-200
                        shadow-[0_4px_24px_rgba(0,212,126,0.25)] flex items-center justify-center gap-2 text-sm hover:-translate-y-0.5"
                    >
                      <div className="absolute inset-0 translate-x-[-100%] group-hover:translate-x-[100%] bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500" />
                      {loading ? (
                        <>
                          <svg className="w-4 h-4" style={{ animation: "spin 0.8s linear infinite" }} viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="12" r="10" stroke="rgba(0,0,0,0.2)" strokeWidth="3" />
                            <path d="M12 2a10 10 0 0 1 10 10" stroke={T.bg} strokeWidth="3" strokeLinecap="round" />
                          </svg>
                          Creating account…
                        </>
                      ) : (
                        <>
                          Create Account
                          <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Sign in link */}
              <p className="text-center text-text-sec text-sm mt-6 fade-6">
                Already have an account?{" "}
                <Link to="/login" className="text-primary font-bold hover:text-primary-hi transition-colors">
                  Login →
                </Link>
              </p>
            </>
          ) : (
            /* ── Success state ── */
            <div className="text-center py-8" style={{ animation: "fadeUp 0.5s ease forwards" }}>
              <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center mx-auto mb-6
                shadow-[0_0_48px_rgba(0,212,126,0.15)]">
                <svg width="34" height="26" viewBox="0 0 34 26" fill="none">
                  <path
                    d="M2 13L12 23L32 3"
                    stroke={T.primary}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="60"
                    style={{ animation: "checkmark 0.5s 0.2s ease forwards", strokeDashoffset: 60 }}
                  />
                </svg>
              </div>
              <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/25 rounded-full px-4 py-1.5 mb-4">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" style={{ animation: "pulseDot 1.5s ease-in-out infinite" }} />
                <span className="text-primary text-xs font-bold tracking-widest uppercase">Account created</span>
              </div>
              <h2 className="text-2xl font-black text-text-pri mb-2">You're all set! 🎉</h2>
              <p className="text-text-sec text-sm mb-6 leading-relaxed max-w-[280px] mx-auto">
                Your RetailIQ workspace is ready. Let's upload your first dataset to get started.
              </p>
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hi text-bg font-black px-8 py-3.5 rounded-xl
                  transition-all duration-200 shadow-lg shadow-primary/25 group text-sm"
              >
                Upload Your First Dataset
                <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
              </Link>
              <p className="text-text-mut text-xs mt-4">You'll be redirected automatically in 3 seconds…</p>
            </div>
          )}
        </div>
      </div>

      {/* Separator */}
      <div
        className="hidden lg:block absolute top-0 bottom-0 left-[48%] w-px"
        style={{ background: `linear-gradient(to bottom, transparent, ${T.border} 20%, ${T.border} 80%, transparent)` }}
      />
    </div>
  );
}