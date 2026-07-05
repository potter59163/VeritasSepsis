"use client";

import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { checkHealth } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { Icon } from "@/components/Icon";

type Status = "checking" | "online" | "offline";

const Ctx = createContext<{ status: Status; retry: () => void }>({ status: "checking", retry: () => {} });
export const useBackend = () => useContext(Ctx);

export function BackendProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("checking");

  const ping = useCallback(async () => {
    const ok = await checkHealth();
    setStatus(ok ? "online" : "offline");
    return ok;
  }, []);

  useEffect(() => {
    let alive = true;
    ping();
    // poll faster while offline so reconnection feels instant
    const id = setInterval(() => { if (alive) ping(); }, 4000);
    return () => { alive = false; clearInterval(id); };
  }, [ping]);

  return (
    <Ctx.Provider value={{ status, retry: ping }}>
      {children}
      <BackendToast status={status} retry={ping} />
    </Ctx.Provider>
  );
}

function BackendToast({ status, retry }: { status: Status; retry: () => void }) {
  const { t } = useLang();
  const prev = useRef<Status>("checking");
  const [justConnected, setJustConnected] = useState(false);
  const [hiddenOffline, setHiddenOffline] = useState(false);

  useEffect(() => {
    if (prev.current !== "online" && status === "online") {
      setJustConnected(true);
      const t = setTimeout(() => setJustConnected(false), 2600);
      prev.current = status;
      return () => clearTimeout(t);
    }
    if (status === "offline") setHiddenOffline(false); // re-show if it drops again
    prev.current = status;
  }, [status]);

  if (status === "online" && !justConnected) return null;
  if (status === "offline" && hiddenOffline) return null;

  const cmd = "python -m uvicorn app.backend.main:app --port 8000";

  return (
    <div
      className="fixed bottom-5 right-5 z-[100] w-[330px] max-w-[calc(100vw-2rem)] rounded-xl2 border-2 bg-white p-4 shadow-card"
      style={{
        animation: "toast-in 0.35s cubic-bezier(0.2,0.7,0.2,1) both",
        borderColor:
          status === "online" ? "#7BE8CB" :
          status === "offline" ? "#F5D98A" : "#BFE0FF",
      }}
    >
      {status === "checking" && (
        <Row icon={<span className="spinner h-4 w-4 text-sky-600" />} title={t("be.connecting.t")} body={t("be.connecting.b")} />
      )}

      {status === "offline" && (
        <div>
          <Row
            icon={<span className="grid h-7 w-7 place-items-center rounded-full bg-sun-soft"><Icon name="moon" size={15} className="text-sun" /></span>}
            title={t("be.offline.t")}
            body={t("be.offline.b")}
          />
          <div className="mt-3 rounded-xl2 bg-cream-well px-3 py-2">
            <div className="label mb-1">{t("be.offline.startwith")}</div>
            <code className="block break-all font-mono text-[10.5px] text-mint-deep">{cmd}</code>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button onClick={retry} className="btn btn-primary btn-sm flex-1">
              <span className="spinner h-3 w-3" /> {t("be.retry")}
            </button>
            <button onClick={() => setHiddenOffline(true)} className="btn btn-ghost btn-sm">{t("be.dismiss")}</button>
          </div>
        </div>
      )}

      {status === "online" && justConnected && (
        <Row icon={<span className="grid h-7 w-7 place-items-center rounded-full bg-mint-soft"><Icon name="sparkles" size={15} className="text-mint-deep" /></span>}
             title={t("be.online.t")} body={t("be.online.b")} />
      )}
    </div>
  );
}

function Row({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div>
        <div className="font-display text-sm font-semibold text-bone">{title}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-bone-dim">{body}</p>
      </div>
    </div>
  );
}
