import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { MessageSquare, Send, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { PageTitle } from "@/components/site/RequireAuth";
import { useAuth } from "@/lib/auth";
import { dateTime, errMsg } from "@/lib/format";
import { seo } from "@/lib/seo";
import { SMS_SENDER, smsStatusLabels } from "@/lib/sms";
import {
  listSmsAdmin,
  getSmsBalance,
  sendCustomerSms,
  updateSmsSettings,
  processSmsQueue,
} from "@/lib/sms.functions";

export const Route = createFileRoute("/admin/sms")({
  head: () => ({
    meta: [
      ...seo("SMS za wateja", "WinPari: SMS za wateja na taarifa za malipo kwa admin.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SmsPage,
});

function SmsPage() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const list = useServerFn(listSmsAdmin);
  const balanceFn = useServerFn(getSmsBalance);
  const send = useServerFn(sendCustomerSms);
  const save = useServerFn(updateSmsSettings);
  const process = useServerFn(processSmsQueue);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<{ signature: string; id: string } | null>(null);
  const data = useQuery({
    queryKey: ["admin-sms", page, search],
    enabled: isAdmin,
    queryFn: () => list({ data: { page, search } }),
    refetchInterval: 15000,
  });
  const balance = useQuery({
    queryKey: ["admin-sms-balance"],
    enabled: isAdmin,
    queryFn: () => balanceFn(),
    staleTime: 60000,
    retry: false,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin-sms"] });
    void qc.invalidateQueries({ queryKey: ["admin-sms-balance"] });
  };
  const run = async (fn: () => Promise<unknown>, success: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const sendNow = async () => {
    const ids = Object.keys(selected).sort();
    if (busy || !ids.length || !message.trim()) return;
    if (
      !window.confirm(
        `Tuma SMS kwa wateja ${ids.length} kwa jina ${SMS_SENDER}? Gharama zitatoka kwenye salio la SwalaSMS.`,
      )
    )
      return;
    const signature = JSON.stringify([ids, message.trim()]);
    if (request.current?.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    const current = request.current;
    if (!current) return;
    setBusy(true);
    try {
      const result = await send({
        data: { userIds: ids, message: message.trim(), requestId: current.id },
      });
      toast.success(
        `SwalaSMS imepokea ${result.accepted}; zinasubiri ${Math.max(0, result.total - result.attempted)}, zimeshindwa ${result.failed}, ukaguzi ${result.uncertain}.`,
      );
      setMessage("");
      setSelected({});
      request.current = null;
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id: string, phone: string | null) =>
    setSelected((current) => {
      const next = { ...current };
      if (id in next) delete next[id];
      else if (Object.keys(next).length < 100) next[id] = phone ?? "—";
      return next;
    });
  if (!isAdmin)
    return (
      <p role="alert" className="p-4 text-destructive">
        Admin pekee anaruhusiwa kutumia SMS.
      </p>
    );
  const settings = data.data?.settings;
  return (
    <div className="space-y-6">
      <PageTitle title="SMS za wateja" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <p className="text-sm text-muted-foreground">Mtumaji</p>
          <p className="text-xl font-bold">{SMS_SENDER}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">Salio la SMS</p>
          <p className="text-2xl font-bold text-primary">
            {balance.isPending ? "…" : (balance.data?.balance ?? "—")}
          </p>
          {balance.data?.countries.map((c) => (
            <span key={c.country} className="ml-2 text-xs text-muted-foreground">
              {c.country}: {c.balance}
            </span>
          ))}
        </div>
        <Button
          size="icon"
          variant="outline"
          aria-label="Sasisha salio la SMS"
          title="Sasisha salio la SMS"
          onClick={() => balance.refetch()}
          disabled={busy || balance.isFetching}
        >
          <RefreshCw className="size-4" />
        </Button>
      </div>
      {balance.error && (
        <p role="alert" className="text-sm text-destructive">
          {errMsg(balance.error)}
        </p>
      )}
      {settings && (
        <div className="flex flex-wrap gap-6 border-b pb-4">
          <Label className="flex items-center gap-3">
            <Switch
              checked={settings.deposit_enabled}
              disabled={busy}
              onCheckedChange={(value) =>
                run(
                  () => save({ data: { deposit: value, withdrawal: settings.withdrawal_enabled } }),
                  "Mipangilio imehifadhiwa.",
                )
              }
            />
            SMS za deposit
          </Label>
          <Label className="flex items-center gap-3">
            <Switch
              checked={settings.withdrawal_enabled}
              disabled={busy}
              onCheckedChange={(value) =>
                run(
                  () => save({ data: { deposit: settings.deposit_enabled, withdrawal: value } }),
                  "Mipangilio imehifadhiwa.",
                )
              }
            />
            SMS za kutoa pesa
          </Label>
        </div>
      )}
      {data.error && (
        <p role="alert" className="text-destructive">
          {errMsg(data.error)}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <MessageSquare className="size-5" />
            Wapokeaji ({Object.keys(selected).length}/100)
          </h2>
          <Input
            aria-label="Tafuta mteja wa SMS"
            placeholder="Jina au namba ya simu"
            maxLength={80}
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value.replace(/[^\p{L}\p{N}+\s.-]/gu, ""));
            }}
          />
          <div className="max-h-80 divide-y overflow-y-auto border-y">
            {data.isPending && <p className="p-3 text-muted-foreground">Inapakia…</p>}
            {data.data?.contacts.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-3 py-3">
                <Checkbox
                  aria-label={`Chagua ${c.phone ?? c.id}`}
                  checked={c.id in selected}
                  disabled={
                    busy || !c.phone || (!(c.id in selected) && Object.keys(selected).length >= 100)
                  }
                  onCheckedChange={() => toggle(c.id, c.phone)}
                />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{c.phone ?? "Hakuna namba"}</b>
                  <span className="block truncate text-xs text-muted-foreground">
                    {c.full_name ?? "—"} · {c.country}
                  </span>
                </span>
              </label>
            ))}
            {data.data?.contacts.length === 0 && (
              <p className="p-3 text-muted-foreground">Hakuna wateja.</p>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{data.data?.total ?? 0} wateja</span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Wateja waliotangulia"
                disabled={page === 0 || busy}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Wateja wanaofuata"
                disabled={(page + 1) * 50 >= (data.data?.total ?? 0) || busy}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </section>
        <section className="min-w-0 space-y-3">
          <h2 className="text-lg font-bold">Ujumbe mpya</h2>
          <Textarea
            aria-label="Ujumbe wa SMS"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1000}
            rows={7}
            placeholder="Andika taarifa kwa wateja…"
            disabled={busy}
          />
          <p className="text-right text-xs text-muted-foreground">{message.length}/1000</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(selected).map(([id, phone]) => (
              <Button
                key={id}
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => toggle(id, phone)}
                aria-label={`Ondoa ${phone}`}
              >
                {phone} ×
              </Button>
            ))}
          </div>
          <Button
            className="w-full"
            onClick={sendNow}
            disabled={busy || !message.trim() || !Object.keys(selected).length}
          >
            <Send className="size-4" />
            {busy ? "Inashughulikia…" : "Tuma SMS"}
          </Button>
        </section>
      </div>
      <section className="space-y-3 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Historia ya SMS</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(() => process({ data: { action: "refresh" } }), "Hali za SMS zimesasishwa.")
              }
            >
              <RefreshCw className="size-4" />
              Kagua zilizotumwa
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Tuma hadi SMS 20 zilizosubiri au zilizokataliwa? Gharama zitatoka SwalaSMS.",
                  )
                )
                  void run(
                    () => process({ data: { action: "send" } }),
                    "Foleni imechakatwa; kagua hali za ujumbe.",
                  );
              }}
            >
              <Send className="size-4" />
              Tuma zilizosubiri
            </Button>
          </div>
        </div>
        <div className="divide-y">
          {data.data?.history.map((row) => (
            <div key={row.id} className="py-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <b>{row.recipient}</b>
                <span
                  className={
                    row.status === "failed" || row.status === "uncertain"
                      ? "text-destructive"
                      : "text-primary"
                  }
                >
                  {smsStatusLabels[row.status] ?? row.status}
                </span>
              </div>
              <p className="mt-1 break-words">{row.message}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {dateTime(row.created_at)} · {row.kind} · Majaribio {row.attempts}
              </p>
              {row.last_error && (
                <p className="mt-1 break-words text-xs text-destructive">{row.last_error}</p>
              )}
            </div>
          ))}
          {data.data?.history.length === 0 && (
            <p className="py-4 text-sm text-muted-foreground">Hakuna SMS bado.</p>
          )}
        </div>
      </section>
    </div>
  );
}
