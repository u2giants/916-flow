// Shared UI tokens and components, shown as a reference page. Static: no house data.
const c = (n: string) => `ui-module__SP2qqW__${n}`;

export default function DesignSystemPage() {
  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Phase 3</p>
        <h1>Design system</h1>
        <p className="muted">The shared tokens and components every screen is moving onto, so the design, money and build sides read as one product.</p>
      </header>

      <section className={c("card")}>
        <h2 className={c("cardTitle")}>Buttons</h2>
        <div className={c("row")}>
          <button className={`${c("button")} ${c("primary")}`} type="button">Primary</button>
          <button className={`${c("button")}`} type="button">Secondary</button>
          <button className={`${c("button")} ${c("ghost")}`} type="button">Ghost</button>
          <button className={`${c("button")}`} type="button" disabled>Disabled</button>
        </div>
      </section>

      <section className={c("card")}>
        <h2 className={c("cardTitle")}>Status</h2>
        <div className={c("row")}>
          <span className={`${c("chip")} ${c("good")}`}>Chosen</span>
          <span className={`${c("chip")}`}>Comparing options</span>
          <span className={`${c("chip")} ${c("warn")}`}>Needs decision</span>
          <span className={`${c("chip")} ${c("bad")}`}>Over the allowance</span>
        </div>
      </section>

      <section className={c("card")}>
        <h2 className={c("cardTitle")}>A room, money style</h2>
        <div className={c("row")}>
          <div className={c("rowMain")}>
            <div className={c("rowTitle")}>Sample room</div>
            <div className={c("rowSub")}>3 of 4 choices made</div>
          </div>
          <div>
            <div className={c("moneyLabel")}>Budget</div>
            <div className={c("money")}>$0</div>
          </div>
        </div>
      </section>

      <section className={c("card")}>
        <h2 className={c("cardTitle")}>Sheet</h2>
        <p className="muted">A detail panel that closes on Escape or a backdrop tap.</p>
        <details>
          <summary className={`${c("button")} ${c("primary")}`}>Open a sheet</summary>
          <div className={c("card")}>Sheet content goes here.</div>
        </details>
      </section>
    </>
  );
}
