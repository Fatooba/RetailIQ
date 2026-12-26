import { useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Upload, Wand2, BarChart3,
  TrendingUp, Sparkles, Settings, LogOut
} from "lucide-react";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import logo from "../assets/RetailIQ-Logo-Just.png";

export function Wordmark({ size = "text-lg" }) {
  return (
    <span className={`font-black tracking-tight ${size}`}>
      <span className="text-text-pri">Retail</span>
      <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">IQ</span>
    </span>
  );
}

function NavItem({ icon: Icon, label, active = false, badge, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold border transition-all duration-200 group
        ${active
          ? "bg-primary/10 text-primary border-primary/20"
          : "border-transparent text-text-sec hover:text-text-pri hover:bg-surface"}`}
    >
      <Icon
        size={17}
        className={`flex-shrink-0 transition-colors ${active ? "text-primary" : "text-text-mut group-hover:text-text-sec"}`}
        strokeWidth={2}
      />
      <span className="flex-1 text-left truncate">{label}</span>
      {badge && Number(badge) > 0 && (
        <span className="bg-primary text-bg text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums">
          {badge}
        </span>
      )}
    </button>
  );
}

export default function Sidebar({ uploadBadge }) {
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut(auth);
      localStorage.removeItem("jwt");
      localStorage.removeItem("user");
      navigate("/login");
    } catch (err) {
      console.error("Error signing out:", err);
    }
  };

  const navItems = [
    { path: "/dashboard",   icon: LayoutDashboard, label: "Dashboard" },
    { path: "/upload",      icon: Upload,          label: "Upload Data", badge: uploadBadge },
    { path: "/cleaning",    icon: Wand2,           label: "Data Cleaning" },
    { path: "/analytics",   icon: BarChart3,       label: "Analytics" },
    { path: "/forecasting", icon: TrendingUp,      label: "Forecasting" },
    { path: "/insights",    icon: Sparkles,        label: "AI Insights" },
  ];

  const isPathActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <aside className="sticky top-0 h-screen flex-shrink-0 w-[220px] flex flex-col bg-bg-deep border-r border-border select-none">
      {/* Fixed 76px height matches the top navbar header so the border-b aligns seamlessly */}
      <div
        onClick={() => navigate("/dashboard")}
        className="h-[76px] flex items-center gap-2.5 px-4 border-b border-border cursor-pointer flex-shrink-0"
      >
        <img src={logo} alt="RetailIQ" className="w-8 h-8 object-contain" />
        <Wordmark size="text-base" />
      </div>

      <nav className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavItem
            key={item.path}
            icon={item.icon}
            label={item.label}
            active={isPathActive(item.path)}
            badge={item.badge}
            onClick={() => navigate(item.path)}
          />
        ))}
      </nav>

      <div className="px-2.5 py-4 space-y-1 border-t border-border flex-shrink-0">
        <NavItem
          icon={Settings}
          label="Settings"
          active={isPathActive("/settings")}
          onClick={() => navigate("/settings")}
        />
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold border border-transparent
            text-text-sec hover:text-danger hover:bg-danger/10 transition-all duration-200"
        >
          <LogOut size={17} strokeWidth={2} />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
}