import { Link } from "react-router";
import { Behavior } from "../components/Behavior";
import { paths } from "../paths";

// The walkthrough follows one real case from Question 3. The figures are
// copied from its results, which are fixed once the engine is frozen.
const COURSE_TESTS = [
  ["remove_extras([1, 1, 1, 2, 3])", "V:[1, 2, 3]", "E:TypeError"],
  ["remove_extras([1, 5, 1, 1, 3, 2])", "V:[1, 5, 3, 2]", "E:TypeError"],
  ["remove_extras([])", "V:[]", "V:[]"],
  ["remove_extras([3, 4, 5, 1, 3])", "V:[3, 4, 5, 1]", "E:TypeError"],
] as const;

const SPLIT = [
  [48, "E:TypeError"],
  [6, "V:None"],
  [2, "V:[0]"],
  [1, "E:ValueError"],
  [1, "TIMEOUT"],
] as const;

const SECTIONS = [
  ["walkthrough", "One case, start to finish"],
  ["model", "What the model does"],
  ["code", "Where code runs"],
  ["results", "How well it works"],
  ["limits", "Limitations"],
  ["data", "Data"],
] as const;

export function About() {
  return (
    <div className="page about">
      <header className="page-head">
        <p className="eyebrow">How it works</p>
        <h1>How Diagnoscope tells mistakes apart</h1>
        <p className="lede">
          A failed test says a program is wrong, not why. Below is one real case from the demo,
          followed by what the model is and isn't trusted with, where student code runs, and how
          well the results hold up against hand labels.
        </p>
        <nav className="toc small" aria-label="On this page">
          {SECTIONS.map(([id, title]) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
        </nav>
      </header>

      <section className="prose" aria-labelledby="walkthrough">
        <h2 id="walkthrough">One case, start to finish</h2>
        <p>
          In <Link to={paths.mistakes(3)}>Question 3</Link>, students write{" "}
          <code>remove_extras(lst)</code>, which returns the list without its repeated items,
          keeping the first of each. The course grades it with four tests.
        </p>
        <ol className="walk">
          <li>
            <h3>
              58 submissions fail the same way <span className="who">Code</span>
            </h3>
            <p>
              Every failing submission runs on the course's tests. 58 of the 306 give the same
              result on all four, so an autograder sends all of them the same message:
            </p>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Course test</th>
                    <th>Expected</th>
                    <th>All 58 give</th>
                  </tr>
                </thead>
                <tbody>
                  {COURSE_TESTS.map(([call, expected, got]) => (
                    <tr key={call}>
                      <td className="call">{call}</td>
                      <td>
                        <Behavior value={expected} />
                      </td>
                      <td>
                        <Behavior value={got} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </li>
          <li>
            <h3>
              The model proposes inputs <span className="who ai">AI</span>
            </h3>
            <p>
              Gemini reads the task, the reference solution and up to six submissions from each
              large group, with comments removed, and suggests inputs that might tell them apart.
              Random and mutated inputs join the pool. Over the whole run that came to 215
              candidates: 24 from the model, 21 mutated and 170 random.
            </p>
          </li>
          <li>
            <h3>
              Code checks each input <span className="who">Code</span>
            </h3>
            <p>
              Every candidate runs on the reference solution, which supplies the expected output,
              and on all 546 submissions marked correct, in a sandbox with no network. 30 were
              duplicates and 17 split nothing. 70 made a few correct submissions disagree with the
              reference: those inputs stay usable, and the submissions are{" "}
              <Link to={paths.flagged(3)}>flagged for the teacher</Link>.
            </p>
          </li>
          <li>
            <h3>
              The most telling input is kept <span className="who">Code</span>
            </h3>
            <p>
              Each round keeps the input that separates the most pairs of submissions still sharing
              a group. The first round picked <code>remove_extras([0])</code>, one of the model's.
              The reference returns <Behavior value="V:[0]" />, and the 58 split five ways:
            </p>
            <ul className="walk-split">
              {SPLIT.map(([size, got], i) => (
                <li key={i}>
                  <strong>{size}</strong> <Behavior value={got} />
                </li>
              ))}
            </ul>
            <p>
              Two more rounds added two random inputs. In all, the 306 failing submissions went from
              69 groups to 90. <Link to={paths.evidence(3)}>See every split</Link>.
            </p>
          </li>
          <li>
            <h3>
              The teacher decides <span className="who">Teacher</span>
            </h3>
            <p>
              The 48 that raise <code>TypeError</code> are one mistake, drafted as “<code>+=</code>{" "}
              operator with integer”: they add a number to a list with <code>+=</code>, which only
              accepts another iterable. The draft names a test as evidence and comes with feedback
              for the students. The teacher edits it, approves it and exports it for all 48.{" "}
              <Link to={paths.mistake(3, 0)}>Open this mistake</Link>.
            </p>
          </li>
        </ol>
      </section>

      <section className="prose" aria-labelledby="model">
        <h2 id="model">What the model does, and what it doesn't</h2>
        <ul>
          <li>
            It never decides a grouping. It proposes inputs, and an input counts only after it has
            run on the reference and on every submission.
          </li>
          <li>
            It drafts a title, likely cause and feedback for each large group. Each draft has to
            name a test as evidence, and the page says whether that test really ran on the group.
          </li>
          <li>
            Its confidence is its own estimate, not a measured probability, and the page says so.
          </li>
          <li>Nothing it writes reaches a student until a teacher approves it.</li>
        </ul>
      </section>

      <section className="prose" aria-labelledby="code">
        <h2 id="code">Where code runs, and what leaves it</h2>
        <ul>
          <li>
            Student programs run in a Docker container with no network access and with memory and
            time limits. For your own class, that container runs on your computer.
          </li>
          <li>
            Gemini sees the task, the reference solution, test results and a few submissions per
            large group, with comments removed. Run with <code>--no-llm</code> and nothing is sent:
            groups are still split, but get no drafts.
          </li>
          <li>
            Approvals and edits are saved in your browser only. Nothing is uploaded or synced.
          </li>
        </ul>
      </section>

      <section className="prose" aria-labelledby="results">
        <h2 id="results">How well it works</h2>
        <p>
          Two assignments were labeled by hand, without seeing any grouping, and each set of groups
          is scored against those labels with pairwise F1. The figures below use the cause codes,
          which split a catch-all <code>crash</code> label by what goes wrong in the code.
        </p>
        <ul>
          <li>
            <Link to={paths.evaluation(3)}>Question 3</Link>: F1 rises from 0.58 with the course's
            tests to 0.63, mostly because groups that held different mistakes get split.
          </li>
          <li>
            <Link to={paths.evaluation(5)}>Question 5</Link>: F1 falls from 0.26 to 0.19. The added
            tests split some submissions the labels count as one mistake.
          </li>
          <li>
            Against the original labels, adding tests lowers F1 on both, and random inputs alone
            score as well as the full engine. The evaluation pages show both.
          </li>
          <li>
            Of 30 drafted hints across three questions, rated by hand, 21 were correct and 9 partly
            right. None was wrong.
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
            The labels and ratings come from one person. The cause codes were written after the
            first run, which is why scores against the original labels are shown next to them.
          </li>
          <li>
            It handles single Python functions with plain inputs, as in these assignments. Programs
            that read files, print, or keep state between calls need a different harness.
          </li>
          <li>Rate limits on the Gemini API cap how many calls a run can make.</li>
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
