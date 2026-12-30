import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AppShell, useCurrentUser } from './AppShell';
import { db } from '@/lib/crm/db';
import { salesSummary } from '@/lib/crm/sales-summary';
import { salesPosition } from '@/lib/crm/sales-position.mjs';
import { CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isClosed, type Lead } from '@/lib/crm/types';
import { useHostingerFollowUpEditor } from './HostingerFollowUpEditor';
import { useToday } from "@/hooks/use-today";

export function HostingerSalesDashboard() {
  const me = useCurrentUser();
  const leads = useQuery({ queryKey: ['leads'], queryFn: () => db.listLeads(), refetchInterval: 30000, refetchOnWindowFocus: 'always' });
  const team = useQuery({ queryKey: ['team'], queryFn: () => db.listEmployees() });
  const today = useToday();
  const { editFollowUp, latest, activityError, followUpDialog } = useHostingerFollowUpEditor();
  const upcoming = useMemo(() => (leads.data ?? []).filter((l) => !isClosed(l.status) && l.next_follow_up && l.next_follow_up.slice(0,10) > today).toSorted((a,b) => (a.next_follow_up ?? '').localeCompare(b.next_follow_up ?? '')), [leads.data, today]);
  const s = useMemo(() => salesSummary(leads.data ?? [], today), [leads.data, today]);
  const names = useMemo(() => new Map(team.data?.map(p => [p.id, p.full_name])), [team.data]);
  const nameOf = (id: string | null) => names.get(id ?? '') ?? 'Unassigned';
  const isLead = (me.data?.roles.includes('sales_head') ?? false) || salesPosition({ title: me.data?.profile?.designation ?? null }) === 'manager' || s.people.length > 1;
  const cards = [
    ['Open leads', s.open], ['Follow-ups due', s.due], ['Qualified', s.qualified], ['New this month', s.newThisMonth], ['Dead', s.lost],
  ] as const;
  const followUpRow = (lead: Lead) => <li key={lead.id} className="border-border flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"><div className="min-w-0 flex-1"><p className="break-words font-medium">{lead.name}</p><p className="mt-1 break-words text-muted-foreground">{lead.next_follow_up} · {nameOf(lead.assigned_to)}</p>{latest.get(lead.id) && <div className="mt-2">{latest.get(lead.id)?.outcome && <p className="font-medium">{latest.get(lead.id)?.outcome}</p>}<p className="whitespace-pre-wrap break-words text-muted-foreground">{latest.get(lead.id)?.notes}</p></div>}</div><Button size="sm" variant="outline" onClick={() => editFollowUp(lead)}><CalendarClock className="size-4" />Update follow-up</Button></li>;
  return <AppShell>
    <p className="eyebrow">Sales</p>
    <h1 className="text-display mt-2">{isLead ? 'Team sales dashboard' : 'My sales dashboard'}</h1>
    {leads.error && <p role="alert" className="text-destructive mt-4">{leads.error.message}</p>}
    {activityError && <p role="alert" className="text-destructive mt-4">{activityError.message}</p>}
    <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map(([label, value]) => <div key={label} className="border-border rounded-lg border p-4"><p className="text-muted-foreground text-xs">{label}</p><p className="text-display mt-1">{leads.isLoading ? '…' : value}</p></div>)}
    </div>
    {isLead && <section className="mt-8"><h2 className="text-section">By team member</h2>
      <div className="border-border mt-3 overflow-x-auto rounded-lg border"><table className="w-full text-sm"><thead><tr className="text-muted-foreground text-left"><th className="p-3">Person</th><th className="p-3">Open</th><th className="p-3">Follow-ups due</th><th className="p-3">Qualified</th><th className="p-3">Dead</th></tr></thead>
        <tbody>{s.people.map((p) => <tr key={p.id ?? 'none'} className="border-border border-t"><td className="p-3">{nameOf(p.id)}</td><td className="p-3">{p.open}</td><td className="p-3">{p.due}</td><td className="p-3">{p.qualified}</td><td className="p-3">{p.lost}</td></tr>)}
        {s.people.length === 0 && <tr><td className="text-muted-foreground p-3" colSpan={5}>No leads yet.</td></tr>}</tbody></table></div></section>}
    <section className="mt-8"><div className="flex items-center justify-between"><h2 className="text-section">Follow-ups due</h2><Link to="/leads" className="text-sm underline">Open lead desk</Link></div>
      <FollowUpList rows={s.dueLeads} renderRow={followUpRow} empty="Nothing due today." /></section>
    <section className="mt-8"><h2 className="text-section">Upcoming follow-ups</h2><FollowUpList rows={upcoming} renderRow={followUpRow} empty="No upcoming follow-ups." /></section>
    {followUpDialog}
  </AppShell>;
}

function FollowUpList({ rows, renderRow, empty }: { rows: Lead[]; renderRow: (lead: Lead) => ReactNode; empty: string }) {
  const [index, move] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const page = Math.min(index, pages - 1);
  return <>
    <ul className="mt-3 space-y-2">
      {rows.slice(page * 25, page * 25 + 25).map(renderRow)}
      {!rows.length && <li className="text-muted-foreground text-sm">{empty}</li>}
    </ul>
    {pages > 1 && <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-sm">
      <Button type="button" variant="outline" disabled={!page} onClick={() => move(page - 1)}>Previous</Button>
      <span aria-live="polite">{page+1} / {pages} · {rows.length} total</span>
      <Button type="button" variant="outline" disabled={page+1 === pages} onClick={() => move(page + 1)}>Next</Button>
    </div>}
  </>;
}
