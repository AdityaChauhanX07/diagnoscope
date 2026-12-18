const STEPS = [
  {
    who: "Code",
    title: "Group by behavior",
    text: "Run every failing submission on the course's tests. Submissions that return the same thing on every test form one group.",
  },
  {
    who: "AI",
    title: "Propose inputs",
    text: "A model reads a few submissions from each large group and suggests inputs that might tell them apart. Random and mutated inputs join the pool.",
  },
  {
    who: "Code",
    title: "Verify",
    text: "Each input runs on the reference solution and on every passing submission, in a sandbox with no network. Inputs they disagree on are dropped or flagged.",
  },
  {
    who: "Code",
    title: "Select",
    text: "Keep the input that splits the most pairs of same-behaving submissions, rerun, and repeat, up to five tests.",
  },
  {
    who: "Teacher",
    title: "Decide",
    text: "Each group gets a draft cause and hint that cite a test. Teachers edit, approve and export them.",
  },
];

export function About() {
  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">About</p>
        <h1>AI proposes. Code execution verifies. Teachers decide.</h1>
        <p className="lede">
          Large programming courses grade with tests, and a failed test says little about why. Two
          submissions can fail the same tests for unrelated reasons, and one feedback message then
          misses at least one of them. Diagnoscope adds the few tests that tell those reasons apart.
        </p>
      </header>

      <ol className="flow" aria-label="How Diagnoscope works">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flow-step">
            <span className={`who ${step.who === "AI" ? "ai" : ""}`}>
              {i + 1}. {step.who}
            </span>
            <h3>{step.title}</h3>
            <p className="small muted">{step.text}</p>
          </li>
        ))}
      </ol>

      <section className="prose" aria-labelledby="responsible">
        <h2 id="responsible">Where the model is trusted, and where it isn't</h2>
        <ul>
          <li>
            The model never decides a grouping. It only proposes inputs, and an input counts only
            after it has been run on the reference and on every submission.
          </li>
          <li>
            Every summary has to name a test as evidence. The page shows whether that test was
            actually run on the group, and warns when it wasn't.
          </li>
          <li>
            Hints are drafts. Nothing is exported until a teacher approves it, and the teacher can
            rewrite any of it first.
          </li>
          <li>
            Student code is sent to the model with comments removed, and without names or ids. The
            model used here is Gemini on Google's free tier.
          </li>
          <li>
            An input that some passing submissions disagree with is flagged, not hidden. Those
            submissions may be wrong, or the task may be ambiguous; the Needs a look page leaves
            that to the teacher.
          </li>
        </ul>
      </section>

      <section className="prose" aria-labelledby="limits">
        <h2 id="limits">Limitations</h2>
        <ul>
          <li>
            Some different bugs can't be told apart by any input. Two submissions that both return
            their input unchanged look the same however they got there.
          </li>
          <li>
            The evaluation labels come from one person. The cause codes were written after the first
            run, which is why scores against the original labels are always shown next to them.
          </li>
          <li>
            It works on single Python functions with plain inputs, as in these assignments. Programs
            that read files, print, or keep state between calls need a different harness.
          </li>
          <li>Free-tier rate limits cap how many model calls a run can make.</li>
        </ul>
      </section>

      <section className="prose" aria-labelledby="data">
        <h2 id="data">Data</h2>
        <p>
          The student programs come from the Refactory dataset, released under the{" "}
          <a href="https://www.gnu.org/licenses/lgpl-3.0.html">LGPL-3.0</a>:
        </p>
        <blockquote className="citation">
          Yang Hu, Umair Z. Ahmed, Sergey Mechtaev, Ben Leong, Abhik Roychoudhury. Re-factoring
          based Program Repair applied to Programming Assignments. ASE 2019.{" "}
          <a href="https://github.com/githubhuyang/refactory">github.com/githubhuyang/refactory</a>
        </blockquote>
      </section>
    </div>
  );
}
