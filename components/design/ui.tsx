import Link from "next/link";
import { HOME_STATUSES, homeStatusLabel, money, type ChoiceRow } from "@/lib/queries/design";
import { setChoiceStatus } from "@/app/design/actions";

/** Class names reused from the original Choices page so the look matches. */
export const cc = (n: string) => `client-module__BdRMNW__${n}`;

export function EmptyCard({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty-card">
      <strong>{title}</strong>
      {children ? <p className="muted">{children}</p> : null}
      <p className="muted">Load spreadsheets in <Link href="/data">Data Bridge</Link> to fill this page.</p>
    </div>
  );
}

export function StatusChip({ status }: { status: string }) {
  const cls = status === "chosen" ? "" : status === "not_needed" ? "" : "considering";
  return <span className={`${cc("choiceStatus")} ${cls}`}>{homeStatusLabel(status)}</span>;
}

/** Homeowner status buttons: posts a server action per click. */
export function StatusForm({ choiceId, current }: { choiceId: string; current: string }) {
  return (
    <div className="small-button-row">
      {HOME_STATUSES.map((s) => (
        <form key={s.value} action={setChoiceStatus} style={{ display: "inline" }}>
          <input type="hidden" name="choiceId" value={choiceId} />
          <input type="hidden" name="status" value={s.value} />
          <button className={s.value === current ? "primary-button" : "small-button"} type="submit" aria-pressed={s.value === current}>
            {s.label}
          </button>
        </form>
      ))}
    </div>
  );
}

/** One choice in the list: title, room, status and planned / selected money. */
export function ChoiceLine({ row, href }: { row: ChoiceRow; href?: string }) {
  const { item, room } = row;
  const planned = item.budgetAllowance == null ? "Budget not set" : money(Number(item.budgetAllowance));
  return (
    <Link className={cc("choiceRow")} href={href ?? `/design/choice/${item.id}`}>
      <div className={cc("choiceTitle")}>
        <strong>{item.itemName ?? item.product ?? "Untitled choice"}</strong>
        <small>{item.category}{item.subcategory ? ` / ${item.subcategory}` : ""}</small>
      </div>
      <div className={cc("choiceRoom")}>{room ? `${room.code ? room.code + " · " : ""}${room.name}` : "Project-wide"}</div>
      <StatusChip status={row.homeStatus} />
      <div className={cc("choiceMoney")}>
        <strong>{row.selected ? row.selected.name : "No product selected"}</strong>
        <small>{planned}</small>
      </div>
    </Link>
  );
}

export function Metric({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="metric-card">
      <span className="muted">{label}</span>
      <strong>{value}</strong>
      {hint ? <small className="muted">{hint}</small> : null}
    </div>
  );
}
