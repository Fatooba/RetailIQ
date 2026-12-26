import { useState, useEffect } from "react";
import {
  Eye, EyeOff, Mail, Lock, Sparkles, ArrowRight,
  TrendingUp, Users, ShoppingBag, AlertCircle, CheckCircle2
} from "lucide-react";
import logo from "../assets/RetailIQ-Logo-Just.png";
import { Link, useNavigate } from "react-router-dom";
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { finishSignIn, signInError } from "../services/auth";
import { auth, googleProvider } from "../firebase.js";
import { T } from "../theme/tokens";

// ── Wordmark ──────────────────────────────────────────────────────────────────
function Wordmark({ size = "text-xl" }) {
  return (
    <span className={`font-bold tracking-tight ${size}`}>
      <span className="text-text-pri">Retail</span>
      <span className="bg-gradient-to-r from-deep to-primary bg-clip-text text-transparent">IQ</span>
    </span>
  );
}

// ── Animated floating metric pill ─────────────────────────────────────────────
function MetricPill({ icon: Icon, label, value, trend, delay = 0, className = "" }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <div
      className={`absolute flex items-center gap-2.5 bg-surface/90 backdrop-blur-md border border-border rounded-2xl px-4 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.4)] transition-all duration-700 ${className}`}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0) scale(1)" : "translateY(16px) scale(0.96)",
      }}
    >
      <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
        <Icon size={14} className="text-primary" />
      </div>
      <div>
        <p className="text-text-sec text-[10px] font-semibold tracking-wider uppercase leading-none mb-0.5">{label}</p>
        <p className="text-text-pri text-sm font-bold leading-none tabular-nums">{value}</p>
      </div>
      <span className="text-primary-hi text-[10px] font-bold bg-primary/10 px-1.5 py-0.5 rounded-md ml-1">{trend}</span>
    </div>
  );
}

// ── Animated SVG chart background ─────────────────────────────────────────────
function AnimatedChart() {
  return (
    <div className="relative w-full h-full">
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 600 400"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={T.primary} stopOpacity="0.18" />
            <stop offset="100%" stopColor={T.primary} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="chartArea2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={T.deep} stopOpacity="0.22" />
            <stop offset="100%" stopColor={T.deep} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="barG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={T.primary} stopOpacity="0.6" />
            <stop offset="100%" stopColor={T.deep} stopOpacity="0.3" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle grid */}
        {[80, 160, 240, 320].map(y => (
          <line key={y} x1="0" y1={y} x2="600" y2={y} stroke={T.border} strokeWidth="0.5" strokeDasharray="4 8" />
        ))}
        {[100, 200, 300, 400, 500].map(x => (
          <line key={x} x1={x} y1="0" x2={x} y2="400" stroke={T.border} strokeWidth="0.5" strokeDasharray="4 8" />
        ))}

        {/* Bars */}
        {[
          [30, 220], [90, 160], [150, 280], [210, 190], [270, 100],
          [330, 230], [390, 140], [450, 80], [510, 170], [570, 60]
        ].map(([x, y], i) => (
          <rect
            key={i}
            x={x - 18}
            y={y}
            width="36"
            height={400 - y}
            rx="4"
            fill="url(#barG)"
            opacity="0.5"
          >
            <animate attributeName="y" from="400" to={y} dur={`${0.6 + i * 0.07}s`} begin={`${i * 0.05}s`} fill="freeze" />
            <animate attributeName="height" from="0" to={400 - y} dur={`${0.6 + i * 0.07}s`} begin={`${i * 0.05}s`} fill="freeze" />
          </rect>
        ))}

        {/* Main line */}
        <path
          d="M30,220 C60,190 80,175 90,160 C110,140 130,295 150,280 C170,265 195,200 210,190 C230,178 255,115 270,100 C290,85 315,245 330,230 C350,215 375,148 390,140 C410,132 435,85 450,80 C470,75 495,178 510,170 C530,162 555,68 570,60"
          fill="none"
          stroke={T.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
          filter="url(#glow)"
          opacity="0.9"
        >
          <animate attributeName="stroke-dasharray" from="0,2000" to="2000,0" dur="2s" fill="freeze" />
        </path>

        {/* Area fill */}
        <path
          d="M30,220 C60,190 80,175 90,160 C110,140 130,295 150,280 C170,265 195,200 210,190 C230,178 255,115 270,100 C290,85 315,245 330,230 C350,215 375,148 390,140 C410,132 435,85 450,80 C470,75 495,178 510,170 C530,162 555,68 570,60 L570,400 L30,400 Z"
          fill="url(#chartArea)"
          opacity="0.8"
        />

        {/* Secondary line */}
        <path
          d="M30,300 C60,280 80,320 90,310 C120,295 140,260 150,340 C180,320 200,290 210,280 C240,265 255,220 270,200 C295,185 315,310 330,300 C360,288 380,240 390,220 C415,200 435,160 450,150 C475,140 495,240 510,230 C535,218 555,150 570,130"
          fill="none"
          stroke={T.deep}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.6"
        >
          <animate attributeName="stroke-dasharray" from="0,2000" to="2000,0" dur="2.5s" begin="0.3s" fill="freeze" />
        </path>
        <path
          d="M30,300 C60,280 80,320 90,310 C120,295 140,260 150,340 C180,320 200,290 210,280 C240,265 255,220 270,200 C295,185 315,310 330,300 C360,288 380,240 390,220 C415,200 435,160 450,150 C475,140 495,240 510,230 C535,218 555,150 570,130 L570,400 L30,400 Z"
          fill="url(#chartArea2)"
          opacity="0.5"
        />

        {/* Glowing dots on primary line */}
        {[[30,220],[90,160],[150,280],[210,190],[270,100],[330,230],[390,140],[450,80],[510,170],[570,60]].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="6" fill={T.primary} opacity="0.15">
              <animate attributeName="r" values="4;8;4" dur="3s" begin={`${i * 0.3}s`} repeatCount="indefinite" />
            </circle>
            <circle cx={x} cy={y} r="3" fill={T.primary} />
          </g>
        ))}
      </svg>
    </div>
  );
}

// ── Input field with animated focus border ────────────────────────────────────
function InputField({ label, type, placeholder, value, onChange, icon: Icon, rightEl, hint, id, autoComplete }) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      {label && (
        <div className="flex items-center justify-between mb-2">
          <label htmlFor={id} className="text-[11px] font-bold tracking-[0.12em] uppercase text-text-sec">{label}</label>
          {hint}
        </div>
      )}
      <div className="relative group">
        {/* Animated border glow */}
        <div
          className={`absolute -inset-[1px] rounded-xl transition-all duration-300 ${focused ? "opacity-100" : "opacity-0"}`}
          style={{
            background: `linear-gradient(135deg, ${T.primary}, ${T.deep}, ${T.primary})`,
            backgroundSize: "200%",
            animation: focused ? "borderSpin 3s linear infinite" : "none",
          }}
        />
        <div className="relative flex items-center bg-bg rounded-xl border border-transparent overflow-hidden">
          <div className="pl-4">
            <Icon size={15} className={`transition-colors duration-200 ${focused ? "text-primary" : "text-text-mut"}`} />
          </div>
          <input
            id={id}
            name={id}
            autoComplete={autoComplete}
            required
            type={type}
            placeholder={placeholder}
            value={value}
            onChange={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="flex-1 bg-transparent px-3 py-3.5 text-sm text-text-pri placeholder-text-mut/70 focus:outline-none"
          />
          {rightEl && <div className="pr-3">{rightEl}</div>}
        </div>
        {/* Static border when not focused */}
        {!focused && (
          <div className="absolute inset-0 rounded-xl border border-border pointer-events-none transition-colors duration-200 group-hover:border-border-hi" />
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();

  async function signIn(method) {
    if (busy) return;
    setBusy(method);
    setError("");
    setNotice("");
    try {
      // Start the popup directly from the click to preserve browser user activation.
      const pending = method === "google" ? signInWithPopup(auth, googleProvider) : null;
      const persistence = setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      const credential = pending
        ? (await Promise.all([pending, persistence]))[0]
        : (await persistence, await signInWithEmailAndPassword(auth, email, password));
      const data = await finishSignIn(credential.user);
      navigate(data.datasetCount === 0 ? "/upload" : "/dashboard", { replace: true });
    } catch (err) {
      setError(signInError(err));
    } finally {
      setBusy("");
    }
  }

  async function resetPassword() {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter your email address above to request a password reset.");
      return;
    }
    setBusy("reset");
    setError("");
    setNotice("");
    try {
      await sendPasswordResetEmail(auth, email);
      setNotice("If an account exists for this email, a password reset link has been sent.");
    } catch (err) {
      setError(signInError(err));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="min-h-screen bg-bg flex overflow-hidden">
      <style>{`
        @keyframes borderSpin { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
        @keyframes floatA { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-12px); } }
        @keyframes floatB { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-8px); } }
        @keyframes floatC { 0%,100% { transform:translateY(0); } 33% { transform:translateY(-6px); } 66% { transform:translateY(-14px); } }
        @keyframes pulse-dot { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:.4; transform:scale(.8); } }
        @keyframes fadeSlideUp { from { opacity:0; transform:translateY(24px); } to { opacity:1; transform:translateY(0); } }
        @keyframes slideInRight { from { opacity:0; transform:translateX(32px); } to { opacity:1; transform:translateX(0); } }
        @keyframes checkmark { from { stroke-dashoffset:40; } to { stroke-dashoffset:0; } }
        .float-a { animation:floatA 4s ease-in-out infinite; }
        .float-b { animation:floatB 5s ease-in-out infinite .5s; }
        .float-c { animation:floatC 6s ease-in-out infinite 1s; }
        .fade-up-1 { animation:fadeSlideUp .6s ease forwards; }
        .fade-up-2 { animation:fadeSlideUp .6s .1s ease forwards; opacity:0; }
        .fade-up-3 { animation:fadeSlideUp .6s .2s ease forwards; opacity:0; }
        .fade-up-4 { animation:fadeSlideUp .6s .3s ease forwards; opacity:0; }
        .fade-up-5 { animation:fadeSlideUp .6s .4s ease forwards; opacity:0; }
        .fade-up-6 { animation:fadeSlideUp .6s .5s ease forwards; opacity:0; }
        .slide-right { animation:slideInRight .7s .15s ease forwards; opacity:0; }
      `}</style>

      {/* ── Left Visual Showcase ── */}
      <div className="hidden lg:flex flex-col w-[52%] relative overflow-hidden bg-bg-deep">
        <div className="absolute inset-0"><AnimatedChart /></div>
        <div className="absolute inset-0 bg-gradient-to-t from-bg-deep via-bg-deep/40 to-transparent pointer-events-none" />
        <div className="absolute top-0 bottom-0 right-0 w-32 bg-gradient-to-r from-transparent to-bg pointer-events-none" />

        <Link to="/" className="relative z-10 p-8 flex items-center gap-2 fade-up-1 w-fit">
          <img src={logo} alt="RetailIQ" className="w-9 h-9 object-contain" />
          <Wordmark size="text-xl" />
        </Link>

        <MetricPill icon={TrendingUp} label="Revenue" value="$24,850" trend="+12.5%" delay={600} className="top-[22%] left-[8%] float-a" />
        <MetricPill icon={Users} label="New Customers" value="1,842" trend="+8.4%" delay={800} className="top-[38%] left-[42%] float-b" />
        <MetricPill icon={ShoppingBag} label="Orders" value="3,742" trend="+9.7%" delay={1000} className="top-[55%] left-[12%] float-c" />

        <div className="absolute bottom-[22%] right-[14%] float-b" style={{ opacity: 0, animation: "fadeSlideUp 0.7s 1.2s ease forwards" }}>
          <div className="bg-surface/95 backdrop-blur border border-border rounded-2xl p-4 max-w-[210px] shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-6 h-6 rounded-lg bg-primary/15 flex items-center justify-center">
                <Sparkles size={11} className="text-primary" />
              </div>
              <span className="text-primary text-[11px] font-bold tracking-wide uppercase">AI Insight</span>
              <span className="ml-auto flex gap-0.5">
                {[0, 0.15, 0.3].map((d, i) => (
                  <span key={i} className="w-1 h-1 rounded-full bg-primary" style={{ animation: `pulse-dot 1.4s ${d}s ease-in-out infinite` }} />
                ))}
              </span>
            </div>
            <p className="text-text-sec text-[11px] leading-relaxed">
              Store #42 predicted <span className="text-text-pri font-semibold">+24% traffic</span> next weekend based on historical trends.
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-auto p-8 pb-10">
          <h2 className="text-3xl font-black text-text-pri leading-tight tracking-tight mb-2" style={{ opacity: 0, animation: "fadeSlideUp 0.7s 0.4s ease forwards" }}>
            Intelligence at<br />
            <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">Light Speed</span>
          </h2>
          <p className="text-text-sec text-sm leading-relaxed max-w-xs" style={{ opacity: 0, animation: "fadeSlideUp 0.7s 0.55s ease forwards" }}>
            Predictive analytics and real-time inventory optimization for modern retail.
          </p>
        </div>
      </div>

      {/* ── Right Auth Form ── */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 py-12 relative bg-bg">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full bg-primary/5 blur-[80px] pointer-events-none" />

        <div className="w-full max-w-[400px] relative z-10">
          <div className="flex flex-col items-center mb-8 fade-up-1">
            <Link to="/" className="relative mb-5">
              <div className="absolute inset-0 rounded-full bg-primary/20 blur-xl scale-150" />
              <img src={logo} alt="RetailIQ" className="relative w-14 h-14 object-contain" />
            </Link>
            <h1 className="text-[28px] font-black text-text-pri tracking-tight mb-1.5">Welcome back</h1>
            <p className="text-text-sec text-sm text-center">Sign in to your RetailIQ workspace</p>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-3 text-danger text-xs mb-4">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div role="status" className="flex items-start gap-2.5 rounded-xl bg-primary/10 border border-primary/25 px-3.5 py-3 text-primary text-xs mb-4">
              <CheckCircle2 size={14} className="flex-shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={e => { e.preventDefault(); signIn("email"); }} className="space-y-4">
            <div className="fade-up-2">
              <InputField
                id="email"
                autoComplete="username"
                label="Business Email"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                icon={Mail}
              />
            </div>

            <div className="fade-up-3">
              <InputField
                id="password"
                autoComplete="current-password"
                label="Password"
                type={showPw ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                icon={Lock}
                hint={
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={resetPassword}
                    className="text-primary text-[11px] font-bold tracking-wide hover:text-primary-hi transition-colors"
                  >
                    Forgot password?
                  </button>
                }
                rightEl={
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="text-text-mut hover:text-text-sec transition-colors"
                  >
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                }
              />
            </div>

            <button
              type="button"
              role="checkbox"
              aria-checked={remember}
              onClick={() => setRemember(!remember)}
              className="flex items-center gap-3 cursor-pointer group fade-up-4 text-left"
            >
              <div
                className={`w-[18px] h-[18px] rounded-md flex items-center justify-center flex-shrink-0 border transition-all duration-200 ${
                  remember
                    ? "bg-primary border-primary shadow-[0_0_12px_rgba(0,212,126,0.4)]"
                    : "bg-bg border-border group-hover:border-border-hi"
                }`}
              >
                {remember && (
                  <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                    <path
                      d="M1 4L3.5 6.5L9 1"
                      stroke={T.bg}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="40"
                      strokeDashoffset="0"
                      style={{ animation: "checkmark 0.2s ease" }}
                    />
                  </svg>
                )}
              </div>
              <span className="text-text-sec text-sm group-hover:text-text-pri transition-colors select-none">
                Remember this device for 30 days
              </span>
            </button>

            <div className="fade-up-5 pt-1">
              <button
                type="submit"
                disabled={Boolean(busy)}
                className="w-full relative overflow-hidden group bg-primary hover:bg-primary-hi disabled:opacity-80 text-bg font-black text-sm py-4 rounded-xl transition-all duration-200 shadow-[0_4px_24px_rgba(0,212,126,0.25)] hover:shadow-[0_4px_32px_rgba(0,212,126,0.4)] flex items-center justify-center gap-2"
              >
                <div className="absolute inset-0 translate-x-[-100%] group-hover:translate-x-[100%] bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-500" />
                {busy === "email" ? (
                  "Signing in…"
                ) : (
                  <>
                    Sign In
                    <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-3 fade-up-6">
              <div className="flex-1 h-px bg-border" />
              <span className="text-text-mut text-[10px] tracking-[0.14em] uppercase font-semibold">or continue with</span>
              <div className="flex-1 h-px bg-border" />
            </div>

            <div className="fade-up-6">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => signIn("google")}
                className="w-full group bg-bg border border-border hover:border-border-hi hover:bg-surface text-text-pri font-semibold py-3.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-3 text-sm"
              >
                <svg width="17" height="17" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" fill="#EA4335" />
                </svg>
                {busy === "google" ? "Signing in…" : "Sign in with Google"}
              </button>
            </div>
          </form>

          <div className="mt-7 text-center space-y-3 fade-up-6">
            <p className="text-text-sec text-sm">
              No account yet?{" "}
              <Link to="/register" className="text-primary font-bold hover:text-primary-hi transition-colors">
                Sign Up →
              </Link>
            </p>
            <div className="flex items-center justify-center gap-5">
              {["Privacy Policy", "Terms", "Support"].map(l => (
                <a key={l} href="#" className="text-text-mut text-xs hover:text-text-sec transition-colors">
                  {l}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Vertical split divider */}
      <div
        className="hidden lg:block absolute top-0 bottom-0 left-[52%] w-px"
        style={{ background: `linear-gradient(to bottom, transparent, ${T.border} 20%, ${T.border} 80%, transparent)` }}
      />
    </div>
  );
}