import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CirclePlay,
  History,
  Menu,
  Moon,
  Sun,
  PanelsTopLeft,
  Wrench,
  X,
} from "lucide-react";
import { Logo, Go, Tabs, Modal } from "../components/ui";
import { Preview } from "../components/Floor";
import { roles } from "../domain/models";
import { preference, useStore } from "../stores/workspace";
import "../styles/landing.css";

const navigation = [
  ["Features", "features"],
  ["How it works", "how"],
  ["Memory intelligence", "memory"],
  ["About", "about"],
];
const features = [
  {
    icon: PanelsTopLeft,
    title: "Equipment tracking",
    description:
      "See which workstations are available and which need attention.",
    anchor: "floor",
  },
  {
    icon: History,
    title: "Incident memory",
    description:
      "Find previous fixes and failed attempts for the device in front of you.",
    anchor: "memory",
  },
  {
    icon: Wrench,
    title: "Maintenance planning",
    description:
      "Use recurring faults to decide which equipment to inspect first.",
    anchor: "how",
  },
];
const workflows = {
  Student: [
    "Scan the QR label or select your workstation on the floor plan.",
    "Report what happened and review previous fixes for that device.",
    "Record the result or ask a technician for help.",
  ],
  Technician: [
    "Claim a report from the incident queue.",
    "Review earlier attempts before starting a repair.",
    "Verify the fix and update the equipment history.",
  ],
  Administrator: [
    "Assign equipment and supervisors to each lab.",
    "Check recurring faults and technician workloads.",
    "Schedule inspections and review completed repairs.",
  ],
};
export function Landing() {
  const dark = useStore((state) => state.landingTheme === "dark");
  const nextTheme = dark ? "light" : "dark";
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState("");
  const [role, setRole] = useState("Student");
  const [memory, setMemory] = useState(true);
  return (
    <div
      className="landing site"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className="mast">
        <header>
          <Logo />
          <nav
            id="public-nav"
            aria-label="Main navigation"
            className={open ? "expanded" : ""}
          >
            {navigation.map(([title, id]) => (
              <button
                key={id}
                aria-haspopup="dialog"
                onClick={() => {
                  setOpen(false);
                  setPanel(id);
                }}
              >
                {title}
              </button>
            ))}
            <Link className="mobileSign" to="/sign-in">
              Sign in
            </Link>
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
              Launch demo <ArrowUpRight />
            </Go>
            <button
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="public-nav"
              className="menu"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </header>
      </div>
      <main onClick={() => setOpen(false)}>
        <section className="lead">
          <div className="bench">
            <img
              src={dark ? "/lab-bench.jpg" : "/lab-bench-light.jpg"}
              fetchPriority="high"
              width="1672"
              height="941"
              alt="A USB-connected microcontroller on an electronics lab bench"
            />
          </div>
          <div className="measure leadInner">
            <div className="leadCopy">
              <div className="kicker">Laboratory operations</div>
              <h1>
                Every failure
                <br />
                teaches the
                <br />
                <em>next user.</em>
              </h1>
              <p>
                Transform everyday laboratory incidents into shared operational
                knowledge.
              </p>
              <div className="leadActions">
                <Go primary to="/demo">
                  Launch interactive demo <ArrowRight />
                </Go>
                <button aria-haspopup="dialog" onClick={() => setPanel("how")}>
                  <CirclePlay />
                  Explore how it works
                </button>
              </div>
            </div>
            <Link className="caseLink" to="/comparison">
              <span className="pin" aria-hidden="true" />
              <span>
                <small>PC-07 &nbsp; / &nbsp; CASE STUDY</small>USB disconnects
                during upload
              </span>
              <ArrowUpRight />
            </Link>
          </div>
        </section>
      </main>
      {panel && (
        <Modal
          key={panel}
          title={
            navigation.find(([, id]) => id === panel)?.[0] ??
            "Interactive floor plan"
          }
          close={() => setPanel("")}
        >
          {panel === "features" && (
            <div className="stack featureList">
              {features.map(({ icon: Icon, title, description, anchor }) => (
                <button
                  key={anchor}
                  onClick={() => {
                    if (anchor === "how") setRole("Administrator");
                    setPanel(anchor);
                  }}
                >
                  <Icon />
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                  <ArrowRight />
                </button>
              ))}
            </div>
          )}
          {panel === "floor" && (
            <div className="floorDialog">
              <Preview />
            </div>
          )}
          {panel === "memory" && (
            <div className="stack">
              <div>
                <h2>What worked on PC-07?</h2>
                <p>
                  When a USB device disappeared during an upload, reinstalling
                  the driver didn’t help. Moving the cable to a rear port did.
                  See how that changes the next student’s checklist.
                </p>
                <Link className="inlineAction" to="/comparison">
                  Run the two-session demo <ArrowRight />
                </Link>
              </div>
              <div className="evidence">
                <div className="row spread">
                  <b>PC-07 &nbsp; / &nbsp; USB connectivity</b>
                  <button
                    role="switch"
                    aria-checked={memory}
                    onClick={() => setMemory(!memory)}
                  >
                    Memory {memory ? "on" : "off"}
                    <i />
                  </button>
                </div>
                <ol aria-live="polite">
                  {(memory
                    ? [
                        "Connect through the rear USB port",
                        "Verify connection stability",
                        "Defer driver reinstallation",
                      ]
                    : [
                        "Inspect the USB cable",
                        "Check the COM port",
                        "Inspect the device driver",
                      ]
                  ).map((step, index) => (
                    <li key={step}>
                      <span>0{index + 1}</span>
                      {step}
                    </li>
                  ))}
                </ol>
                <small>
                  Geniffy simulation ·{" "}
                  {memory
                    ? "Using a confirmed fix from this workstation"
                    : "Using the standard device checklist"}
                </small>
              </div>
            </div>
          )}
          {panel === "how" && (
            <div className="stack">
              <div>
                <p>
                  Lab notes often stay with the person who wrote them. LabTrace
                  keeps the evidence with the equipment, so the next shift can
                  pick up where the last one stopped.
                </p>
              </div>
              <div>
                <Tabs items={[...roles]} value={role} set={setRole} />
                <ol className="workflow">
                  {workflows[role as keyof typeof workflows].map((line) => (
                    <li key={line}>
                      <Check />
                      {line}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
          {panel === "about" && (
            <div className="stack">
              <div>
                <h2>LabTrace</h2>
                <p>
                  Track laboratory equipment, report incidents and share
                  verified repairs across sessions.
                </p>
                <p>Built for Studio1 Buildathon 2026 · PS-06 Open Innovation</p>
              </div>
              <Go primary to="/demo">
                Choose a demo role <ArrowRight />
              </Go>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
