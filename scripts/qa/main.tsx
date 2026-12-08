import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { connect, disconnect, getAccount, watchAccount } from "@wagmi/core";
import { useQueryClient } from "@tanstack/react-query";
import App from "../../src/App";
import { HelmetProvider } from "react-helmet-async";
import Providers from "../../src/Providers";
import config, { qaAccount, qaOperator, qaObserver, qaState, qaReadControls, selectQaAccount, selectQaReportedChain } from "./wallet";
import "../../src/index.css";

function QAControls() {
  const queryClient = useQueryClient();
  const [, update] = useState(0);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [acStatus, setAcStatus] = useState<{
    scenario: string;
    scenarios: { id: string; label: string }[];
    season: number;
    cycleId: number;
    chillFactor: string;
    requiredChillFactor: string;
    totalBdvConverted: string;
  } | null>(null);
  const [acBusy, setAcBusy] = useState(false);

  const loadAcStatus = async () => {
    try {
      const res = await fetch("/__qa/auto-convert/status");
      if (res.ok) setAcStatus(await res.json());
    } catch {
      // Ignore if AutoConvert middleware is unavailable
    }
  };

  useEffect(() => {
    const refresh = () => update((value) => value + 1);
    const unwatch = watchAccount(config, { onChange: refresh });
    window.addEventListener("qa-wallet-update", refresh);
    void loadAcStatus();
    return () => { unwatch(); window.removeEventListener("qa-wallet-update", refresh); };
  }, []);

  const switchScenario = async (scenario: string) => {
    setAcBusy(true);
    setError("");
    try {
      const res = await fetch("/__qa/auto-convert/scenario", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Scenario switch failed");
      setAcStatus(body);
      await queryClient.invalidateQueries();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAcBusy(false);
    }
  };

  const advanceSeasons = async (seasons: number) => {
    setAcBusy(true);
    setError("");
    try {
      const res = await fetch("/__qa/auto-convert/advance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seasons }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Advance season failed");
      setAcStatus(body);
      await queryClient.invalidateQueries();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAcBusy(false);
    }
  };
  return <aside style={{ position: "relative", padding: 8, background: "#fff3cd", fontSize: 12 }}>
    <strong>LOCAL FORK QA — no real funds / no extension wallet. Tractor orders and Pod Market orders/listings are NEW local entries only, after block 53178878; not production subgraph coverage. Convert bonus/capacity charts show only actual local fork observations since that block, not full historical data.</strong>{" "}
    <button onClick={() => setCollapsed((value) => !value)}>{collapsed ? "Expand QA controls" : "Collapse QA controls"}</button>{" "}
    {!collapsed && <>
    <button onClick={() => void connect(config, { connector: config.connectors[0] }).catch((e) => setError(e.message))}>Connect QA wallet</button>{" | "}
    <button onClick={() => void disconnect(config)}>Disconnect QA wallet</button>{" | "}
    <button onClick={() => selectQaAccount(qaAccount)}>Use QA publisher</button>{" | "}
    <button onClick={() => selectQaAccount(qaOperator)}>Use QA operator</button>{" | "}
    <button onClick={() => selectQaAccount(qaObserver)}>Use fork depositor</button>{" | "}
    <button onClick={() => { qaState.rejectNext = true; update((value) => value + 1); }}>Reject next transaction</button>
    {" | "}<button onClick={() => selectQaReportedChain(1338)}>Simulate wrong wallet network</button>
    {" | "}<button onClick={() => selectQaReportedChain(1337)}>Restore wallet network</button>
    <div>
      <button onClick={() => qaReadControls.setDepositFailure(true)}>Fail deposit RPC reads</button>{" | "}
      <button onClick={() => qaReadControls.setDepositFailure(false)}>Restore deposit RPC reads</button>{" | "}
      <button disabled={qaReadControls.state.estimatePending} onClick={() => qaReadControls.armEstimateHold()}>Hold next exit estimate</button>{" | "}
      <button onClick={() => qaReadControls.releaseEstimate()}>Release exit estimate</button>
      <span> · read failures: {qaReadControls.state.failedReads} · failing: {String(qaReadControls.state.failDepositReads)} · estimate: {qaReadControls.state.estimatePending ? "held" : qaReadControls.state.holdNextEstimate ? "armed" : "normal"}</span>
    </div>
    <div>{getAccount(config).status}: {qaState.account} · wallet chain {qaState.reportedChainId} (RPC fixed to local 1337) · submitted {qaState.sends.length} · reject next: {String(qaState.rejectNext)}</div>
    {acStatus && (
      <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid #d4b85b", display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        <strong>AutoConvert QA (Season {acStatus.season} · Cycle #{acStatus.cycleId}):</strong>
        {acStatus.scenarios.map((s) => (
          <button
            key={s.id}
            disabled={acBusy}
            onClick={() => void switchScenario(s.id)}
            style={{
              padding: "2px 8px",
              borderRadius: 6,
              border: "1px solid #8a6d1b",
              background: acStatus.scenario === s.id ? "#246645" : "#fff",
              color: acStatus.scenario === s.id ? "#fff" : "#111",
              cursor: acBusy ? "wait" : "pointer",
            }}
          >
            {s.label}
          </button>
        ))}
        <button
          disabled={acBusy}
          onClick={() => void advanceSeasons(1)}
          style={{ padding: "2px 8px", borderRadius: 6, border: "1px solid #246645", background: "#e8f5ee", cursor: acBusy ? "wait" : "pointer" }}
        >
          +1 Season (Sunrise)
        </button>
        <button
          disabled={acBusy}
          onClick={() => void advanceSeasons(5)}
          style={{ padding: "2px 8px", borderRadius: 6, border: "1px solid #246645", background: "#e8f5ee", cursor: acBusy ? "wait" : "pointer" }}
        >
          +5 Seasons
        </button>
        {acBusy && <span>Applying on-chain state…</span>}
      </div>
    )}
    <details><summary>Local transaction receipts ({qaState.sends.length})</summary>
      {qaState.sends.map(({ hash }) => <div key={hash}>Local transaction: {hash}</div>)}
    </details>
    {error && <p role="alert">{error}</p>}
    </>}
  </aside>;
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><Providers><HelmetProvider><App /><QAControls /></HelmetProvider></Providers></React.StrictMode>,
);
