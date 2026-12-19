import { useRef, useState } from "react";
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
      <main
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
      </main>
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
