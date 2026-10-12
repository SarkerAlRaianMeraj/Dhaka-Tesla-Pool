/*
 * How it works from the spec (§4, id="how"): three glass step cards followed by
 * four glass capability cards. Copy verbatim from the spec.
 */
const STEPS = [
  {
    number: "01 / Pickup",
    title: "Pickup",
    body: "Set a point along a corridor. The pool meets you there, not at a fixed stop.",
  },
  {
    number: "02 / Match & price",
    title: "Match & price",
    body: "Compatible riders merge into one ride, with the fare fixed at the moment you request.",
  },
  {
    number: "03 / Ride",
    title: "Ride",
    body: "A shared seat and a split fare, with clear ride status from pickup to arrival.",
  },
];

const CAPABILITIES = [
  { title: "Ride matching", body: "Compatible routes come together in one pool." },
  { title: "Fare integrity", body: "The fare stays fixed — never mid-ride surprises." },
  { title: "Seat capacity", body: "A seat is held at the source. No overbooked pools." },
  { title: "Honest status", body: "The rider and driver see the same ride state." },
];

export function HowItWorks() {
  return (
    <section id="how" aria-label="How the pool works">
      <div className="page-container landing-how">
        <div className="landing-how-head">
          <div>
            <p className="landing-eyebrow">A shared journey, in three steps</p>
            <h2 className="landing-section-h2">How the pool works</h2>
          </div>
          <p className="landing-how-caption">Pickup. Match. Go.</p>
        </div>

        <div className="landing-how-grid-3">
          {STEPS.map((step) => (
            <article key={step.number} className="glass-card landing-how-card">
              <p className="landing-how-card-number">{step.number}</p>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>

        <div className="landing-how-grid-4">
          {CAPABILITIES.map((cap) => (
            <article key={cap.title} className="glass-card landing-cap-card">
              <h3>{cap.title}</h3>
              <p>{cap.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}