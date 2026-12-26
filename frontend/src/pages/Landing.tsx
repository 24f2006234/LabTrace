import { useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Clock3,
  Usb,
  QrCode,
  Cable,
  ArrowUpRight,
  Moon,
  Sun,
  ClipboardList,
  ListChecks,
  BadgeCheck,
  GraduationCap,
  Wrench,
  LayoutDashboard,
  ShieldCheck,
  UserX,
  Building2,
  ListOrdered,
  X,
} from "lucide-react";
import { B, Logo, Go, Modal } from "../components/ui";
import { preference, useStore } from "../stores/workspace";
import "../styles/landing.css";

const story = [
  {
    title: "Equipment",
    icon: QrCode,
    text: "A student connects an Arduino to PC-07. Scanning the workstation tag opens its repair history.",
  },
  {
    title: "Open incident",
    icon: Clock3,
    text: "The board disconnects every time the student uploads a sketch. They log the problem against PC-07.",
  },
  {
    title: "Recent attempts",
    icon: Usb,
    text: "Reinstalling the driver changes nothing. The student switches to a rear USB port and the upload finishes.",
  },
  {
    title: "Verified fix",
    icon: Check,
    text: "The next time someone reports a dropped USB connection on PC-07, LabTrace suggests the rear port first.",
  },
];

export function Landing() {
  const dark = useStore((s) => s.landingTheme === "dark");
  const nextTheme = dark ? "light" : "dark";
  const [step, setStep] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  function openStory(button: HTMLButtonElement, index: number) {
    opener.current = button;
    setStep(index);
  }
  function closeStory() {
    setStep(null);
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  }
  const scene = step === null ? null : story[step];

  return (
    <div className="landing site">
      <header>
        <Logo />
        <nav aria-label="Sections">
          {sections.map(([id, label]) => (
            <a key={id} href={"#" + id}>
              {label}
            </a>
          ))}
        </nav>
        <div className="row">
          <button
            className="landingTheme"
            aria-label={"Switch to " + nextTheme + " theme"}
            title={"Switch to " + nextTheme + " theme"}
            onClick={() => preference("landingTheme", nextTheme)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <Link className="sign" to="/sign-in">
            Sign in
          </Link>
          <Go primary to="/demo">
            Launch demo
          </Go>
        </div>
      </header>
      <main>
        <section
          className="lead"
          id="home"
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse") return;
            const { style } = e.currentTarget;
            style.setProperty(
              "--pan",
              (e.clientX / window.innerWidth - 0.5) * 18 + "px",
            );
            style.setProperty(
              "--lift",
              (e.clientY / window.innerHeight - 0.5) * 14 + "px",
            );
          }}
          onPointerLeave={({ currentTarget }) => {
            currentTarget.style.removeProperty("--pan");
            currentTarget.style.removeProperty("--lift");
          }}
        >
          <div className="leadCopy">
            <div className="desk-tile desk-brand" aria-hidden="true">
              <img src="/mark.svg" alt="" width="440" height="392" />
            </div>
            <h1>
              Every failure teaches{" "}
              <span>
                the next user.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 320 24"
                  preserveAspectRatio="none"
                >
                  <path pathLength="1" d="M4 19 Q120 -2 312 9 Q274 10 233 18" />
                </svg>
              </span>
            </h1>
            <p>
              Log equipment issues and share the fixes that worked in your lab.
            </p>
            <Go primary to="/demo">
              Launch demo <ArrowRight aria-hidden="true" />
            </Go>
          </div>
          <div className="desk-art">
            <button
              className="desk-folder desk-gear"
              aria-haspopup="dialog"
              aria-label={story[0].title + " for PC-07"}
              onClick={(e) => openStory(e.currentTarget, 0)}
            >
              <strong>Equipment</strong>
              <span className="desk-tile desk-qr">
                <QrCode />
              </span>
              <span className="desk-tile bench">
                <img
                  src={dark ? "/lab-bench.jpg" : "/lab-bench-light.jpg"}
                  fetchPriority="high"
                  width="1672"
                  height="941"
                  alt=""
                />
              </span>
              <span className="desk-tile desk-usb">
                <Usb />
              </span>
            </button>
            <button
              aria-haspopup="dialog"
              aria-label="View sample incident for PC-07"
              onClick={(e) => openStory(e.currentTarget, 1)}
              className="caseLink desk-folder"
            >
              <strong>Open incident</strong>
              <span className="desk-ticket">
                <b>PC-07 · Arduino</b>
                <span>
                  USB disconnects
                  <br />
                  during upload
                </span>
                <small>
                  <Clock3 /> View incident <ArrowUpRight />
                </small>
              </span>
              <span className="desk-sleeve" />
              <span className="desk-tile desk-clock" aria-hidden="true">
                <i>
                  <b />
                </i>
              </span>
            </button>
            <button
              className="desk-folder desk-attempts"
              aria-haspopup="dialog"
              aria-label={story[2].title + " for PC-07"}
              onClick={(e) => openStory(e.currentTarget, 2)}
            >
              <strong>Recent attempts</strong>
              <span>
                <Cable />
                <span>
                  Reinstall driver<small>PC-07</small>
                </span>
                <b>Failed</b>
              </span>
              <span>
                <Usb />
                <span>
                  Rear USB port<small>PC-07</small>
                </span>
                <b>Worked</b>
              </span>
            </button>
            <button
              className="desk-note"
              aria-haspopup="dialog"
              aria-label={story[3].title + " for PC-07"}
              onClick={(e) => openStory(e.currentTarget, 3)}
            >
              <span className="desk-paper">
                <i />
                Arduino keeps
                <br />
                disconnecting?
                <br />
                Try the rear USB
                <br />
                port on PC-07.
              </span>
              <span className="desk-sleeve" />
              <span className="desk-tile desk-check">
                <Check />
              </span>
            </button>
          </div>
        </section>
        <Sections />
      </main>
      <Footer />
      {step !== null && scene && (
        <Modal title="PC-07 · Arduino" close={closeStory}>
          <div className="caseStory">
            <div className="caseSteps">
              {story.map(({ title, icon: Icon }, index) => (
                <button
                  key={title}
                  aria-label={title}
                  title={title}
                  aria-current={step === index ? "step" : undefined}
                  onClick={() => setStep(index)}
                >
                  <Icon />
                </button>
              ))}
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div key={step} className="caseScene">
                <strong>{scene.title}</strong>
                <p>{scene.text}</p>
              </div>
            </div>
            <div className="row spread">
              <B
                variant="outline"
                disabled={step === 0}
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft /> Back
              </B>
              {step === story.length - 1 ? (
                <Go primary to="/demo">
                  Launch demo <ArrowRight />
                </Go>
              ) : (
                <B onClick={() => setStep(step + 1)}>
                  {story[step + 1].title} <ArrowRight />
                </B>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

const sections = [
  ["how", "How it works"],
  ["memory", "Memory"],
  ["roles", "Roles"],
  ["trust", "Trust"],
] as const;

const steps = [
  {
    icon: QrCode,
    title: "Scan the workstation",
    text: "A QR tag on PC-07 opens its record: open incidents, earlier reports and repairs.",
  },
  {
    icon: ClipboardList,
    title: "Report the symptom",
    text: "The student logs what happened, such as an Arduino dropping during every upload.",
  },
  {
    icon: ListChecks,
    title: "Record each attempt",
    text: "Every approved step is marked as worked or failed, so the dead ends are kept too.",
  },
  {
    icon: BadgeCheck,
    title: "Confirm the fix",
    text: "Once a technician verifies the outcome, it becomes memory for the next person at PC-07.",
  },
];

const plans = {
  off: [
    ["Replace the USB cable", "Default order"],
    ["Reinstall the board driver", "Default order"],
    ["Try the rear USB port", "Default order"],
  ],
  on: [
    ["Try the rear USB port", "Worked on PC-07 · Session 1"],
    ["Replace the USB cable", "Untested on this machine"],
    ["Reinstall the board driver", "Failed on PC-07 · moved last"],
  ],
};

const roles = [
  {
    icon: GraduationCap,
    title: "Student",
    text: "Scan a QR code or select a workstation, report symptoms, try approved steps and confirm the outcome.",
  },
  {
    icon: Wrench,
    title: "Technician",
    text: "Triage incidents, review earlier attempts, verify repairs and schedule maintenance.",
  },
  {
    icon: LayoutDashboard,
    title: "Administrator",
    text: "Inspect equipment availability, open critical queues and manage labs, people and reports.",
  },
];

const principles = [
  {
    icon: ShieldCheck,
    title: "Confirmed outcomes only",
    text: "Memory holds verified technical evidence, not guesses or unreviewed notes.",
  },
  {
    icon: UserX,
    title: "No personal data",
    text: "Names, credentials and contact details never enter the memory store.",
  },
  {
    icon: Building2,
    title: "Scoped to your lab",
    text: "Recall is limited to equipment your organisation is authorised to see.",
  },
  {
    icon: ListOrdered,
    title: "Safe, catalogued actions",
    text: "Retrieved text is treated as evidence. Only approved steps are ever suggested.",
  },
];

function Reveal({
  children,
  className,
  delay = 0,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "li";
}) {
  const Tag = as === "li" ? motion.li : motion.div;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </Tag>
  );
}

function Heading({
  kicker,
  title,
  text,
}: {
  kicker: string;
  title: ReactNode;
  text?: string;
}) {
  return (
    <Reveal className="secHead">
      <span className="kicker">{kicker}</span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
    </Reveal>
  );
}

function Plan({ on }: { on: boolean }) {
  const items = on ? plans.on : plans.off;
  return (
    <div className={"plan" + (on ? " on" : "")}>
      <div className="planHead">
        <strong>Memory {on ? "ON" : "OFF"}</strong>
        <small>{on ? "Recalls PC-07 history" : "No historical input"}</small>
      </div>
      <ol>
        {items.map(([step, note], i) => (
          <li
            key={step}
            className={
              on && i === 0 ? "good" : on && i === items.length - 1 ? "bad" : ""
            }
          >
            <span className="num">{i + 1}</span>
            <span>
              {step}
              <small>{note}</small>
            </span>
            {on && i === 0 && <Check aria-label="Worked before" />}
            {on && i === items.length - 1 && <X aria-label="Failed before" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Sections() {
  return (
    <>
      <section className="sec" id="how" aria-labelledby="how-title">
        <Heading
          kicker="How it works"
          title={<span id="how-title">From a report to a remembered fix</span>}
          text="LabTrace attaches confirmed troubleshooting outcomes to the equipment itself, so the knowledge stays with the machine instead of leaving with the student."
        />
        <ol className="steps">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} as="li" className="step" delay={i * 0.08}>
              <span className="stepIcon">
                <Icon aria-hidden="true" />
              </span>
              <span className="stepNum">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="sec band" id="memory" aria-labelledby="memory-title">
        <Heading
          kicker="The memory moment"
          title={
            <span id="memory-title">
              Same planner. <em>One difference.</em>
            </span>
          }
          text="Both checklists come from the same troubleshooting planner. With memory off it receives no history. With memory on it sees what worked and what failed on PC-07 before."
        />
        <Reveal className="plans">
          <Plan on={false} />
          <Plan on />
        </Reveal>
        <Reveal className="secFoot">
          <small>
            Illustrative simulation of the PC-07 scenario. Times and orders
            explain the interface and are not recorded results.
          </small>
          <Go to="/comparison">
            Compare plans <ArrowRight aria-hidden="true" />
          </Go>
        </Reveal>
      </section>

      <section className="sec" id="roles" aria-labelledby="roles-title">
        <Heading
          kicker="Built for the whole lab"
          title={<span id="roles-title">One record, three workflows</span>}
        />
        <div className="cards">
          {roles.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} className="card" delay={i * 0.08}>
              <Icon aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="sec" id="trust" aria-labelledby="trust-title">
        <Heading
          kicker="Memory you can trust"
          title={<span id="trust-title">Evidence, not hearsay</span>}
        />
        <div className="principles">
          {principles.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} className="principle" delay={i * 0.06}>
              <Icon aria-hidden="true" />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="sec">
        <Reveal className="closing">
          <h2>
            Tomorrow, someone else sits at PC-07.
            <span>Let them start with what worked.</span>
          </h2>
          <div className="row">
            <Go primary to="/demo">
              Launch demo <ArrowRight aria-hidden="true" />
            </Go>
            <Go to="/sign-in">Sign in</Go>
          </div>
        </Reveal>
      </section>
    </>
  );
}

function Footer() {
  return (
    <footer className="siteFoot">
      <Logo />
      <p>
        A fictional PS-06 Buildathon demo using synthetic data. Not affiliated
        with any institution.
      </p>
      <nav aria-label="Footer">
        {sections.map(([id, label]) => (
          <a key={id} href={"#" + id}>
            {label}
          </a>
        ))}
      </nav>
    </footer>
  );
}
