import { requestSuperuser, signInSuperuser, validateSuperuserSession } from "./lib/superuser-api.js";
import { useEffect, useState, useRef } from "react";
import {
  Bike,
  LayoutDashboard,
  Users,
  ShieldCheck,
  Search,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  X,
  LogOut,
  RefreshCw,
  Eye,
  EyeOff,
  Check,
  Clock,
  AlertCircle,
  LockKeyhole,
} from "lucide-react";
const statuses = [
  ["pending", "Awaiting review"],
  ["verified", "Verified riders"],
  ["missing", "Missing submission"],
  ["all", "All riders"],
];
const shown = (v) =>
  v === null || v === undefined || v === "" ? "Not supplied" : String(v);
const badge = (r) =>
  r.verified
    ? "Verified"
    : r.verificationSubmitted
      ? "Pending review"
      : "Not submitted";
function Badge({ r }) {
  return (
    <span
      className={
        "badge " +
        (r.verified ? "green" : r.verificationSubmitted ? "amber" : "gray")
      }
    >
      {badge(r)}
    </span>
  );
}
export default function App() {
  const [session, setSession] = useState(null),
    [boot, setBoot] = useState(true),
    [login, setLogin] = useState({ username: "", password: "" }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("pending"),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0),
    [data, setData] = useState({ items: [], total: 0 }),
    [loading, setLoading] = useState(false),
    [stats, setStats] = useState(null),
    [refresh, setRefresh] = useState(0);
  const dialogRef = useRef(null);
  const loginInFlight = useRef(false);
  const authGeneration = useRef(0);
  const [selected, setSelected] = useState(null),
    [rider, setRider] = useState(null),
    [detailError, setDetailError] = useState(""),
    [detailLoading, setDetailLoading] = useState(false),
    [reveal, setReveal] = useState(false),
    [history, setHistory] = useState({ items: [], total: 0 }),
    [hp, setHp] = useState(0),
    [reason, setReason] = useState(""),
    [decision, setDecision] = useState(null),
    [saving, setSaving] = useState(false);
  function clear() {
    authGeneration.current += 1;
    setSession(null);
    setRider(null);
    setSelected(null);
    setData({ items: [], total: 0 });
    setStats(null);
    setSearch("");
    setQuery("");
    setPage(0);
    setFilter("pending");
    setHistory({ items: [], total: 0 });
    setReason("");
    setDecision(null);
    setReveal(false);
    setLogin({ username: "", password: "" });
    setError("");
    setNotice("");
  }
  function api(path, options = {}) {
    const generation = authGeneration.current;
    return requestSuperuser(path, options, {
      csrfToken: session?.csrfToken,
      onUnauthorized: () => {
        if (generation === authGeneration.current) clear();
      },
    });
  }
  useEffect(() => {
    let active = true;
    api("/auth/session")
      .then((s) => {
        if (active) setSession(validateSuperuserSession(s));
      })
      .catch((e) => {
        if (active && e.status !== 401) setError(e.message);
      })
      .finally(() => {
        if (active) setBoot(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    if (!session) return;
    let active = true;
    setLoading(true);
    setError("");
    api(
      "/riders?" +
        new URLSearchParams({ verification: filter, query, page, size: 20 }),
    )
      .then((v) => {
        if (active) setData(v);
      })
      .catch((e) => {
        if (active) {
          setData({ items: [], total: 0 });
          setError(e.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session, filter, query, page, refresh]);
  useEffect(() => {
    if (!session) return;
    let active = true;
    Promise.all(
      ["all", "pending", "verified", "missing"].map((verification) =>
        api(
          "/riders?" + new URLSearchParams({ verification, size: 1, page: 0 }),
        ),
      ),
    )
      .then((v) => {
        if (active) setStats(v.map((x) => x.total));
      })
      .catch(() => {
        if (active) setStats(null);
      });
    return () => {
      active = false;
    };
  }, [session, refresh]);
  useEffect(() => {
    if (!session || selected === null) return;
    let active = true;
    setRider(null);
    setDetailError("");
    setDetailLoading(true);
    setReveal(false);
    setDecision(null);
    setReason("");
    api("/riders/" + selected)
      .then((v) => {
        if (active) setRider(v);
      })
      .catch((e) => {
        if (active) setDetailError(e.message);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected, session]);
  useEffect(() => {
    if (!session || selected === null) return;
    let active = true;
    setHistory({ items: [], total: 0 });
    api(`/riders/${selected}/verification-history?page=${hp}&size=10`)
      .then((v) => {
        if (active) setHistory(v);
      })
      .catch((e) => {
        if (active) setDetailError(e.message);
      });
    return () => {
      active = false;
    };
  }, [selected, hp, session, refresh]);
  useEffect(() => {
    if (selected === null) return;
    const key = (e) => {
      if (e.key === "Escape" && !saving) close();
      if (e.key === "Tab") {
        const nodes = dialogRef.current?.querySelectorAll(
          "button:not(:disabled),textarea,input,a[href]",
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = old;
    };
  }, [selected, saving]);
  function close() {
    setSelected(null);
    setRider(null);
    setReason("");
    setDecision(null);
    setReveal(false);
  }
  async function signIn(e) {
    e.preventDefault();
    if (loginInFlight.current) return;
    loginInFlight.current = true;
    authGeneration.current += 1;
    setBusy(true);
    setError("");
    try {
      const s = await signInSuperuser(login);
      setLogin({ username: "", password: "" });
      setSession(s);
    } catch (e) {
      setError(e.message);
    } finally {
      loginInFlight.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/logout", { method: "POST" });
      clear();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setSaving(true);
    setDetailError("");
    try {
      const updated = await api(`/riders/${selected}/verification`, {
        method: "PATCH",
        body: JSON.stringify({
          verified: decision,
          expectedVersion: rider.verificationVersion,
          reason: reason.trim(),
        }),
      });
      setRider(updated);
      setDecision(null);
      setReason("");
      setNotice(
        "Verification decision saved. Rider eligibility has been updated.",
      );
      setRefresh((v) => v + 1);
    } catch (e) {
      setDetailError(e.message);
      if (e.status === 409) {
        setDecision(null);
        setReason("");
        try {
          setRider(await api("/riders/" + selected));
        } catch {
          setRider(null);
        }
      }
    } finally {
      setSaving(false);
    }
  }
  if (boot)
    return (
      <div className="splash">
        <Bike size={36} />
        <p>Opening your workspace…</p>
      </div>
    );
  if (!session)
    return (
      <div className="login">
        <section className="login-art">
          <div className="brand">
            <span>
              <Bike />
            </span>
            rider<span className="brand-dot">.</span>
          </div>
          <div>
            <div className="eyebrow">OPERATIONS WORKSPACE</div>
            <h1>
              Great rides start
              <br />
              with trusted riders.
            </h1>
            <p>
              A dedicated workspace to review rider details,
              <br />
              manage verification, and keep the network moving.
            </p>
          </div>
          <small>Rider · Super Admin Console</small>
        </section>
        <main className="login-form">
          <div className="secure">
            <LockKeyhole size={18} /> SECURE OPERATOR ACCESS
          </div>
          <h2>Welcome back.</h2>
          <p>Sign in with your Super Admin account.</p>
          <form onSubmit={signIn}>
            <label>
              Operator username
              <input
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
                required
                value={login.username}
                onChange={(e) =>
                  setLogin({ ...login, username: e.target.value })
                }
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                disabled={busy}
                required
                value={login.password}
                onChange={(e) =>
                  setLogin({ ...login, password: e.target.value })
                }
              />
            </label>
            {error && (
              <div role="alert" className="alert">
                {error}
              </div>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Signing in…" : "Sign in to workspace"}{" "}
              <ArrowUpRight size={18} />
            </button>
          </form>
          <div className="login-note">
            <ShieldCheck size={20} />
            <span>
              Access is limited to the two configured operators.
              <br />
              Rider and customer accounts cannot sign in here.
            </span>
          </div>
        </main>
      </div>
    );
  const details = rider?.verificationDetails;
  return (
    <div className="app">
      <aside className="sidebar" inert={selected !== null}>
        <a className="brand" href="/" aria-label="Rider home">
          <span>
            <Bike />
          </span>
          rider<span className="brand-dot">.</span>
        </a>
        <div className="workspace">SUPER ADMIN</div>
        <nav>
          <button
            className="nav-item active"
            onClick={() => {
              setFilter("pending");
              setPage(0);
            }}
          >
            <LayoutDashboard size={19} />
            Verification hub
            <ChevronRight size={15} />
          </button>
        </nav>
        <div className="sidebar-note">
          <ShieldCheck size={24} />
          <strong>Trust is a team effort.</strong>
          <p>Every review helps build a safer rider network.</p>
        </div>
        <div className="operator">
          <span className="avatar">
            {session.username?.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <strong>{session.username}</strong>
            <small>Super Admin</small>
          </div>
          <button
            className="icon"
            title="Sign out"
            aria-label="Sign out"
            onClick={logout}
            disabled={busy}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="main" inert={selected !== null}>
        <header>
          <span>
            Workspace <ChevronRight size={13} /> <b>Rider verification</b>
          </span>
          <span className="session">
            <span /> Secure session
          </span>
        </header>
        <main className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">RIDER OPERATIONS</div>
              <h1>
                Verification hub<span>.</span>
              </h1>
              <p>Review the details. Build a trusted network.</p>
            </div>
            <button
              className="secondary"
              onClick={() => setRefresh((v) => v + 1)}
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
          {notice && (
            <div className="success" role="status">
              {notice}
              <button
                className="icon"
                onClick={() => setNotice("")}
                aria-label="Dismiss"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {error && (
            <div role="alert" className="alert">
              {error}
            </div>
          )}
          <div className="stats">
            {[
              ["Total riders", Users, "all"],
              ["Awaiting review", Clock, "pending"],
              ["Verified riders", ShieldCheck, "verified"],
              ["Not submitted", AlertCircle, "missing"],
            ].map(([label, Icon, f], i) => (
              <button
                key={f}
                className={"stat " + (filter === f ? "selected" : "")}
                onClick={() => {
                  setFilter(f);
                  setPage(0);
                }}
              >
                <span>
                  {label}
                  <Icon size={18} />
                </span>
                <strong>{stats ? stats[i].toLocaleString() : "—"}</strong>
                <small>
                  {i === 1
                    ? "Ready for your review"
                    : i === 2
                      ? "Eligible for future dispatch"
                      : i === 3
                        ? "Verification details missing"
                        : "Across your rider network"}
                  <ArrowUpRight size={13} />
                </small>
              </button>
            ))}
          </div>
          <section className="rider-section">
            <div className="section-head">
              <div>
                <h2>
                  Rider directory <span>{data.total}</span>
                </h2>
                <p>Manage submissions and verification status.</p>
              </div>
              <div className="search">
                <Search size={17} />
                <input
                  aria-label="Search riders"
                  placeholder="Search name, email or phone"
                  maxLength={100}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    className="icon"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="tabs">
              {statuses.map(([v, t]) => (
                <button
                  className={filter === v ? "active" : ""}
                  key={v}
                  onClick={() => {
                    setFilter(v);
                    setPage(0);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>RIDER</th>
                    <th>CONTACT</th>
                    <th>VERIFICATION</th>
                    <th>ACCOUNT</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {!loading &&
                    data.items.map((r) => (
                      <tr key={r.riderId}>
                        <td>
                          <div className="rider-name">
                            <span className="avatar">
                              {(r.name || r.userName || "R")
                                .slice(0, 2)
                                .toUpperCase()}
                            </span>
                            <div>
                              <strong>{shown(r.name || r.userName)}</strong>
                              <small>
                                Rider #{r.riderId} · @{shown(r.userName)}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span>{shown(r.email)}</span>
                          <small>{shown(r.mobileNumber)}</small>
                        </td>
                        <td>
                          <Badge r={r} />
                        </td>
                        <td>
                          <span
                            className={
                              r.accountEnabled ? "account" : "disabled"
                            }
                          >
                            {r.accountEnabled ? "Enabled" : "Disabled"}
                          </span>
                          <small>{shown(r.status).replaceAll("_", " ")}</small>
                        </td>
                        <td>
                          <button
                            className="review"
                            onClick={() => {
                              setSelected(r.riderId);
                              setHp(0);
                            }}
                          >
                            Review <ArrowUpRight size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {loading ? (
                <div className="empty">
                  <RefreshCw className="spin" />
                  <h3>Loading riders…</h3>
                </div>
              ) : (
                !data.items.length && (
                  <div className="empty">
                    <Users size={30} />
                    <h3>
                      {error ? "Could not load riders" : "You’re all caught up"}
                    </h3>
                    <p>
                      {error
                        ? "Use Refresh to try again."
                        : query
                          ? "No riders match your search."
                          : "No riders in this view right now."}
                    </p>
                  </div>
                )
              )}
            </div>
            <div className="pagination">
              <span>
                {data.total
                  ? `${page * 20 + 1}–${Math.min((page + 1) * 20, data.total)} of ${data.total} riders`
                  : "0 riders"}
              </span>
              <div>
                <button
                  className="secondary"
                  disabled={page === 0 || loading}
                  onClick={() => setPage((v) => v - 1)}
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
                <button
                  className="secondary"
                  disabled={(page + 1) * 20 >= data.total || loading}
                  onClick={() => setPage((v) => v + 1)}
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
          <footer>
            <ShieldCheck size={15} /> Rider details are private. Review only for
            an authorized verification purpose.
          </footer>
        </main>
      </div>
      {selected !== null && (
        <div className="overlay">
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-title"
            className="drawer"
          >
            <div className="drawer-head">
              <div className="eyebrow">RIDER REVIEW</div>
              <button
                className="icon"
                autoFocus
                disabled={saving}
                onClick={close}
                aria-label="Close review"
              >
                <X />
              </button>
            </div>
            <h2 id="review-title">{rider?.name || "Rider details"}</h2>
            <p className="muted">
              Rider #{selected} · Review submitted information
            </p>
            {detailError && (
              <div className="alert" role="alert">
                {detailError}
              </div>
            )}
            {detailLoading ? (
              <div className="empty">Loading private details…</div>
            ) : !rider ? (
              <button
                className="secondary"
                onClick={() => {
                  const id = selected;
                  setSelected(null);
                  setTimeout(() => setSelected(id), 0);
                }}
              >
                Retry details
              </button>
            ) : (
              <>
                <div className="detail-status">
                  <Badge r={rider} />
                  <span
                    className={rider.accountEnabled ? "account" : "disabled"}
                  >
                    {rider.accountEnabled
                      ? "Account enabled"
                      : "Account disabled"}
                  </span>
                </div>
                <h3>Account information</h3>
                <div className="fields">
                  {[
                    ["Username", rider.userName],
                    ["Email", rider.email],
                    ["Mobile", rider.mobileNumber],
                    ["Availability", rider.status],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <label>{k}</label>
                      <span>{shown(v)}</span>
                    </div>
                  ))}
                </div>
                {details ? (
                  <>
                    <div className="details-heading">
                      <h3>Identity & bank details</h3>
                      <button
                        className="secondary"
                        onClick={() => setReveal((v) => !v)}
                      >
                        {reveal ? <EyeOff size={15} /> : <Eye size={15} />}{" "}
                        {reveal ? "Mask" : "Reveal"}
                      </button>
                    </div>
                    <div className="fields">
                      {[
                        ["Aadhaar", details.aadhaarCardNumber],
                        ["PAN", details.panCardNumber],
                        ["Driving licence", details.drivingLicenseNumber],
                        ["Bank account", details.bankAccountNumber],
                        ["IFSC", details.bankIfscCode],
                        ["Account holder", details.bankAccountName],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <label>{k}</label>
                          <span>
                            {!v
                              ? "Not supplied"
                              : reveal
                                ? String(v)
                                : "•••• " + String(v).slice(-4)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <h3>Address</h3>
                    <p className="address">
                      {[
                        details.addressLine1,
                        details.addressLine2,
                        details.city,
                        details.state,
                        details.postalCode,
                        details.countryCode,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Not supplied"}
                    </p>
                    <div className="decision">
                      <h3>Verification decision</h3>
                      <p>
                        Verification controls eligibility for future rides. It
                        does not cancel an active ride or authenticate documents
                        automatically.
                      </p>
                      {decision === null ? (
                        <button
                          className={rider.verified ? "secondary" : "primary"}
                          disabled={!rider.verified && !rider.accountEnabled}
                          onClick={() => setDecision(!rider.verified)}
                        >
                          {rider.verified
                            ? "Remove verification"
                            : "Approve rider"}
                          <ShieldCheck size={17} />
                        </button>
                      ) : (
                        <>
                          <strong>
                            {decision
                              ? "Approve this rider?"
                              : "Remove this rider’s verification?"}
                          </strong>
                          <label>
                            Review reason
                            <textarea
                              maxLength={500}
                              placeholder="Explain your review without including identity or bank numbers."
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                              disabled={saving}
                            />
                          </label>
                          <small>{reason.length}/500 characters</small>
                          <div className="actions">
                            <button
                              className="secondary"
                              disabled={saving}
                              onClick={() => {
                                setDecision(null);
                                setReason("");
                              }}
                            >
                              Cancel
                            </button>
                            <button
                              className="primary"
                              disabled={saving || !reason.trim()}
                              onClick={save}
                            >
                              {saving ? "Saving…" : "Confirm decision"}
                              <Check size={16} />
                            </button>
                          </div>
                        </>
                      )}
                      {!rider.accountEnabled && (
                        <p className="muted">
                          Disabled accounts cannot be approved.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="empty">
                    <AlertCircle />
                    <h3>Submission not received</h3>
                    <p>
                      The rider must submit verification details before a
                      review.
                    </p>
                  </div>
                )}
                <h3>Review history</h3>
                {history.items.length ? (
                  history.items.map((h) => (
                    <div className="history" key={h.id}>
                      <span
                        className={
                          "history-dot " + (h.newVerified ? "green" : "amber")
                        }
                      />
                      <div>
                        <strong>
                          {h.newVerified ? "Verified" : "Verification removed"}
                        </strong>
                        <p>{h.reason}</p>
                        <small>
                          {h.actor} · {new Date(h.createdAt).toLocaleString()}
                        </small>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="muted">No dashboard decisions recorded.</p>
                )}
                {history.total > 10 && (
                  <div className="actions">
                    <button
                      className="secondary"
                      disabled={!hp}
                      onClick={() => setHp((v) => v - 1)}
                    >
                      Previous
                    </button>
                    <span>Page {hp + 1}</span>
                    <button
                      className="secondary"
                      disabled={(hp + 1) * 10 >= history.total}
                      onClick={() => setHp((v) => v + 1)}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
