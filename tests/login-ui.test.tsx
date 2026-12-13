// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A fake database: answers the RPCs the store makes and records which token each call carried.
const calls: { fn: string; args?: unknown; token: string | null }[] = [];
let currentToken: string | null = null;
let hasLoginOwner = true;
let validTokens = new Set<string>();
const PIN = "135790";

function emptyQuery() {
  const q: Record<string, unknown> = {};
  const self = () => q;
  for (const m of ["select", "order", "eq", "limit"]) q[m] = self;
  q.single = () => Promise.resolve({ data: { id: 1, display_name: "ผู้เล่น", tagline: "", avatar_url: "" }, error: null });
  q.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res);
  return q;
}

const fakeDb = {
  rpc: (fn: string, args?: Record<string, unknown>) => {
    calls.push({ fn, args, token: currentToken });
    if (fn === "check_edit_session") return Promise.resolve({ data: currentToken && validTokens.has(currentToken) ? "owner" : null, error: null });
    if (fn === "login_owner" && !hasLoginOwner)
      return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public.login_owner(p_pin, p_remember)" } });
    if (fn === "login_owner" || fn === "login_edit") {
      if (args?.p_pin !== PIN) return Promise.resolve({ data: { ok: false, error: "PIN ไม่ถูกต้อง" }, error: null });
      const token = `tok-${validTokens.size + 1}`;
      validTokens.add(token);
      return Promise.resolve({ data: { ok: true, token, name: "owner" }, error: null });
    }
    if (fn === "logout_edit") {
      if (currentToken) validTokens.delete(currentToken);
      return Promise.resolve({ data: null, error: null });
    }
    if (fn === "ledger") return Promise.resolve({ data: [], error: null });
    return Promise.resolve({ data: null, error: null });
  },
  from: () => emptyQuery(),
};

vi.mock("@/lib/supabase", () => ({
  db: () => fakeDb,
  setEditToken: (t: string | null) => {
    currentToken = t;
  },
  must: <T,>(res: { data: T | null; error: { message: string } | null }) => {
    if (res.error) throw new Error(res.error.message);
    return res.data as T;
  },
}));

const { StoreProvider, useStore } = await import("@/lib/store");
const { LoginScreen } = await import("@/components/LoginScreen");

function Probe() {
  const s = useStore();
  if (s.auth === "checking") return <div id="state">checking</div>;
  if (s.auth === "out") return <LoginScreen />;
  return (
    <div>
      <div id="state">{s.data ? "in-with-data" : "in-loading"}</div>
      <button id="logout" onClick={() => void s.logout()}>
        out
      </button>
    </div>
  );
}

let root: Root;
let host: HTMLDivElement;

async function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<StoreProvider><Probe /></StoreProvider>));
  await act(async () => {});
}

const state = () => host.querySelector("#state")?.textContent ?? (host.querySelector("#pin") ? "login" : "?");
const key = (label: string) => [...host.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label || b.textContent === label)!;
async function typePin(pin: string) {
  for (const d of pin) await act(async () => key(d).click());
}
async function submit() {
  await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === "เข้าสู่ระบบ")!.click());
  await act(async () => {});
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  calls.length = 0;
  currentToken = null;
  hasLoginOwner = true;
  validTokens = new Set();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("login page", () => {
  it("shows the login page and loads no data when there is no saved login", async () => {
    await mount();
    expect(state()).toBe("login");
    expect(calls.map((c) => c.fn)).not.toContain("ledger");
  });

  it("logs in with the right PIN, remembers it in localStorage and loads the data", async () => {
    await mount();
    await typePin(PIN);
    await submit();
    expect(state()).toBe("in-with-data");
    expect(localStorage.getItem("editToken")).toBe("tok-1");
    expect(sessionStorage.getItem("editToken")).toBeNull();
    expect(calls.find((c) => c.fn === "login_owner")?.args).toEqual({ p_pin: PIN, p_remember: true });
    expect(calls.filter((c) => c.fn === "ledger").every((c) => c.token === "tok-1")).toBe(true);
  });

  it("keeps an unremembered login only for this browser session", async () => {
    await mount();
    await act(async () => (host.querySelector("input[type=checkbox]") as HTMLInputElement).click());
    await typePin(PIN);
    await submit();
    expect(state()).toBe("in-with-data");
    expect(sessionStorage.getItem("editToken")).toBe("tok-1");
    expect(localStorage.getItem("editToken")).toBeNull();
    expect(calls.find((c) => c.fn === "login_owner")?.args).toEqual({ p_pin: PIN, p_remember: false });
  });

  it("shows the error and stays on the login page for a wrong PIN", async () => {
    await mount();
    await typePin("111111");
    await submit();
    expect(state()).toBe("login");
    expect(host.textContent).toContain("PIN ไม่ถูกต้อง");
    expect(localStorage.getItem("editToken")).toBeNull();
  });

  it("falls back to login_edit when the database does not have login_owner yet", async () => {
    hasLoginOwner = false;
    await mount();
    await typePin(PIN);
    await submit();
    expect(state()).toBe("in-with-data");
    expect(calls.map((c) => c.fn)).toContain("login_edit");
  });

  it("opens straight in with a remembered login", async () => {
    validTokens.add("saved");
    localStorage.setItem("editToken", "saved");
    await mount();
    expect(state()).toBe("in-with-data");
  });

  it("drops an expired saved login and shows the login page", async () => {
    localStorage.setItem("editToken", "expired");
    await mount();
    expect(state()).toBe("login");
    expect(localStorage.getItem("editToken")).toBeNull();
  });

  it("logs out back to the login page", async () => {
    validTokens.add("saved");
    localStorage.setItem("editToken", "saved");
    await mount();
    await act(async () => (host.querySelector("#logout") as HTMLButtonElement).click());
    expect(state()).toBe("login");
    expect(localStorage.getItem("editToken")).toBeNull();
    expect(validTokens.has("saved")).toBe(false);
  });

  it("accepts the PIN from the keyboard", async () => {
    await mount();
    for (const d of PIN) await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: d })));
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })));
    await act(async () => {});
    expect(state()).toBe("in-with-data");
  });
});
