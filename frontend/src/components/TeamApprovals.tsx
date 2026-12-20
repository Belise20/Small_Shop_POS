"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

type PendingCashier = { id: string; email: string };

export function TeamApprovals() {
  const { role } = useAuth();
  const [cashiers, setCashiers] = useState<PendingCashier[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadCashiers = useCallback(async () => {
    setError("");
    try {
      setCashiers(await api<PendingCashier[]>("/auth/cashiers/pending/"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load cashier requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCashiers();
  }, [loadCashiers]);

  async function approve(cashier: PendingCashier) {
    setBusyId(cashier.id);
    setError("");
    setMessage("");
    try {
      await api(`/auth/cashiers/${cashier.id}/approve/`, { method: "POST" });
      setCashiers((current) => current.filter((entry) => entry.id !== cashier.id));
      setMessage(`${cashier.email} is approved. They can sign in now.`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not approve this cashier.");
    } finally {
      setBusyId("");
    }
  }

  if (role !== "owner") {
    return <div className="error-banner" role="alert">Only the owner can approve cashier accounts.</div>;
  }

  return (
    <section>
      <div className="page-heading"><div><h1>Team approvals</h1><p>Review cashier account requests before they can use the shop.</p></div></div>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {message && <div className="notice" role="status">{message}</div>}
      <div className="card">
        {loading ? <p>Loading cashier requests…</p>
          : cashiers.length === 0 ? <p>No cashier accounts are waiting for approval.</p>
          : <div className="table-wrap"><table><thead><tr><th>Email</th><th>Action</th></tr></thead><tbody>
            {cashiers.map((cashier) => <tr key={cashier.id}><td>{cashier.email || "No email address"}</td><td>
              <button className="button" disabled={busyId === cashier.id} onClick={() => void approve(cashier)}>
                {busyId === cashier.id ? "Approving…" : "Approve"}
              </button>
            </td></tr>)}
          </tbody></table></div>}
      </div>
    </section>
  );
}
