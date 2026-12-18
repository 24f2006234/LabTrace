import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Clock3,
  Usb,
  QrCode,
  Cable,
  ArrowUpRight,
  Moon,
  Sun,
} from "lucide-react";
import { Logo, Go, Modal } from "../components/ui";
import { preference, useStore } from "../stores/workspace";
import "../styles/landing.css";

export function Landing() {
  const dark = useStore((s) => s.landingTheme === "dark");
  const nextTheme = dark ? "light" : "dark";
  const [incidentOpen, setIncidentOpen] = useState(false);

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
          if (e.pointerType === "mouse")
            e.currentTarget.style.setProperty(
              "--pan",
              (e.clientX / window.innerWidth - 0.5) * 10 + "px",
            );
        }}
        onPointerLeave={(e) =>
          e.currentTarget.style.setProperty("--pan", "0px")
        }
      >
        <div className="leadCopy">
          <div className="desk-tile desk-brand" aria-hidden="true">
            <img src="/mark.svg" alt="" width="440" height="392" />
          </div>
          <h1>
            Every failure teaches <span>the next user.</span>
          </h1>
          <p>
            Track equipment issues and share verified fixes across your lab.
          </p>
          <Go primary to="/demo">
            Launch demo
          </Go>
        </div>
        <div className="desk-art">
          <div className="desk-note" aria-hidden="true">
            <div className="desk-paper">
              <i />
              Arduino keeps
              <br />
              disconnecting?
              <br />
              Try the rear USB
              <br />
              port on PC-07.
            </div>
            <div className="desk-sleeve" />
            <div className="desk-tile desk-check">
              <Check />
            </div>
          </div>
          <div className="desk-folder desk-attempts" aria-hidden="true">
            <strong>Recent attempts</strong>
            <div>
              <Cable />
              <span>
                Reinstall driver<small>PC-07</small>
              </span>
              <b>Failed</b>
            </div>
            <div>
              <Usb />
              <span>
                Rear USB port<small>PC-07</small>
              </span>
              <b>Worked</b>
            </div>
          </div>
          <div className="desk-folder desk-gear" aria-hidden="true">
            <strong>Equipment</strong>
            <div className="desk-tile desk-qr">
              <QrCode />
            </div>
            <div className="desk-tile bench">
              <img
                src={dark ? "/lab-bench.jpg" : "/lab-bench-light.jpg"}
                fetchPriority="high"
                width="1672"
                height="941"
                alt=""
              />
            </div>
            <div className="desk-tile desk-usb">
              <Usb />
            </div>
          </div>
          <button
            aria-haspopup="dialog"
            aria-label="View sample incident for PC-07"
            onClick={() => setIncidentOpen(true)}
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
        </div>
      </main>
      {incidentOpen && (
        <Modal title="PC-07 · Arduino" close={() => setIncidentOpen(false)}>
          <div className="stack">
            <p>
              The Arduino disconnected during uploads. Reinstalling the driver
              made no difference.
            </p>
            <p>
              <strong>Verified fix</strong>
              <br />
              Switching to the rear USB port kept the board connected through
              the upload.
            </p>
            <Go primary to="/demo">
              Launch demo
            </Go>
          </div>
        </Modal>
      )}
    </div>
  );
}
