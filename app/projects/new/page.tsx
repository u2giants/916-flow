import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/lib/db/client";
import { PROJECT_COOKIE } from "@/lib/project";
import s from "./new-project.module.css";
import { AddressPicker } from "@/components/AddressPicker";

async function createProject(form: FormData) {
  "use server";
  const v = (k: string) => (String(form.get(k) ?? "").trim() || null);
  const name = v("name");
  if (!name) throw new Error("A house name is required.");
  const db = await getDb();
  const [p] = await db.insert(schema.projects).values({
    name, shortName: v("shortName"), address: v("address"), city: v("city"), state: v("state"),
    phase: v("phase") ?? "Preconstruction", ownerName: v("ownerName"),
    startDate: v("startDate"), targetCompletion: v("targetCompletion"), totalBudget: v("totalBudget"),
    settings: { zip: v("zip"), lat: Number(v("lat")) || null, lng: Number(v("lng")) || null },
  }).returning();
  (await cookies()).set(PROJECT_COOKIE, p.id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/data");
}

const PHASES = ["Planning", "Design", "Preconstruction", "Construction", "Closeout", "Complete"];

const icons = {
  house: <path d="M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9" />,
  pin: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};
type IconName = keyof typeof icons;

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[name]}
    </svg>
  );
}

type Span = "span6" | "span4" | "span3" | "span2" | "span1";

function Field({ name, label, hint, type = "text", required, placeholder, span = "span6", big, money }: {
  name: string; label: string; hint?: string; type?: string; required?: boolean; placeholder?: string;
  span?: Span; big?: boolean; money?: boolean;
}) {
  const input = (
    <input id={name} name={name} type={type} required={required} placeholder={placeholder}
      className={big ? `${s.input} ${s.big}` : s.input}
      {...(money ? { min: 0, step: "any", inputMode: "decimal" as const } : {})} />
  );
  return (
    <div className={`${s.field} ${s[span]}`}>
      <label htmlFor={name} className={s.label}>
        {label}{required && <span className={s.req}>*</span>}
        {hint && <span className={s.hint}> · {hint}</span>}
      </label>
      {money ? <div className={s.money}>{input}</div> : input}
    </div>
  );
}

function Card({ icon, title, sub, children }: { icon: IconName; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className={s.card}>
      <div className={s.cardHead}>
        <div className={s.cardIcon}><Icon name={icon} /></div>
        <div>
          <h2 className={s.cardTitle}>{title}</h2>
          <p className={s.cardSub}>{sub}</p>
        </div>
      </div>
      <div className={s.grid}>{children}</div>
    </section>
  );
}

export default function NewProjectPage() {
  return (
    <div className={s.wrap}>
      <aside className={s.hero}>
        <div className={s.heroIcon}><Icon name="house" size={32} /></div>
        <p className={s.eyebrow}>New house</p>
        <h1 className={s.heroTitle}>Let&rsquo;s set up your house</h1>
        <p className={s.heroText}>A few basics to start. Only the name is required, and you can change any of it later.</p>
        <ol className={s.steps}>
          <li><span className={`${s.num} ${s.numActive}`}>1</span><span><b>Describe the house</b>Name, address and where things stand.</span></li>
          <li><span className={s.num}>2</span><span><b>Load the spreadsheets</b>Budget, schedule and vendors come in through Data Bridge.</span></li>
          <li><span className={s.num}>3</span><span><b>Run the build</b>Track costs, decisions and progress in one place.</span></li>
        </ol>
      </aside>

      <form action={createProject} className={s.form}>
        <Card icon="house" title="The house" sub="What you and your team will call it.">
          <Field name="name" label="House name" required placeholder="e.g. Lakeview Residence" big />
          <Field name="shortName" label="Short name" hint="shown in the top bar" placeholder="Lakeview" span="span3" />
          <Field name="ownerName" label="Owner" placeholder="Who the house is for" span="span3" />
          <div className={`${s.field} ${s.span6}`}>
            <span className={s.label} id="phase-label">Where is it right now?</span>
            <div className={s.phases} role="radiogroup" aria-labelledby="phase-label">
              {PHASES.map((p) => (
                <label key={p} className={s.phase}>
                  <input type="radio" name="phase" value={p} defaultChecked={p === "Preconstruction"} />
                  <span>{p}</span>
                </label>
              ))}
            </div>
          </div>
        </Card>

        <Card icon="pin" title="Location" sub="Where the house is being built.">
          <div className={`${s.field} ${s.span6}`}>
            <label htmlFor="address" className={s.label}>Street address</label>
            <AddressPicker inputClassName={s.input} />
          </div>
          <Field name="city" label="City" span="span3" />
          <Field name="state" label="State" placeholder="NY" span="span2" />
          <Field name="zip" label="ZIP" span="span1" />
        </Card>

        <Card icon="calendar" title="Schedule & budget" sub="Rough numbers are fine. Refine them anytime.">
          <Field name="startDate" label="Start date" type="date" span="span2" />
          <Field name="targetCompletion" label="Target completion" type="date" span="span2" />
          <Field name="totalBudget" label="Total budget" type="number" placeholder="1500000" span="span2" money />
        </Card>

        <div className={s.actions}>
          <p className={s.note}>Next, you&rsquo;ll load the house&rsquo;s spreadsheets.</p>
          <button className={s.submit} type="submit">Create house <Icon name="arrow" /></button>
        </div>
      </form>
    </div>
  );
}
