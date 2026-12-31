"use client";

import { ArrowDown, Check, CircleHelp } from "lucide-react";
import { missingFields } from "@/lib/intake";
import { type Terms } from "@/lib/domain";
import { Pande } from "./shared";

export function Clarification({
  terms,
  mode,
  flags,
  issues,
  weightAlert,
  revise,
  confirmZero,
}: {
  terms: Partial<Terms>;
  mode: string;
  flags: string[];
  issues: Partial<Record<keyof Terms, string>>;
  weightAlert: string;
  revise: () => void;
  confirmZero: (key: Exclude<keyof Terms, "name" | "price" | "phone">) => void;
}) {
  const missing = missingFields(terms);
  const warnings = Object.keys(issues).length
    ? missing.flatMap(({ key }) => (issues[key] ? [issues[key]] : []))
    : flags;
  const next = missing[0];
  const key = next?.key;
  const ready = !next && !weightAlert;
  return (
    <section
      className={"intakeHint" + (ready ? " intakeReady" : "")}
      aria-label="Klarifikasi Pande"
    >
      <div className="intakeHeading">
        <Pande pose="teaching" />
        <div>
          <b>{ready ? "Hasil pembacaan Pande" : "Pande perlu memastikan"}</b>
          <small>{mode}</small>
        </div>
      </div>
      {warnings.length > 0 && !ready && (
        <div className="intakeWarnings">
          {warnings.map((flag) => (
            <p key={flag}>{flag}</p>
          ))}
        </div>
      )}
      <div role="status" aria-atomic="true">
        {weightAlert ? (
          <p>{weightAlert}</p>
        ) : next ? (
          <>
            <p>{next.question}</p>
            <small>
              {missing.length} isian perlu diperiksa ·{" "}
              {missing.map((m) => m.label).join(", ")}
            </small>
          </>
        ) : (
          <>
            <p>Semua isian wajib sudah terisi.</p>
            <small>Periksa kembali angka dan biaya sebelum menyimpan.</small>
          </>
        )}
      </div>
      {weightAlert ? (
        <button type="button" className="link" onClick={revise}>
          <CircleHelp /> Perbaiki bobot pada pesan
        </button>
      ) : (
        next && (
          <div className="intakeActions">
            <button
              type="button"
              className="link"
              onClick={(e) => {
                const input = e.currentTarget.form?.elements.namedItem(key);
                if (input instanceof HTMLInputElement) {
                  input.focus({ preventScroll: true });
                  input.scrollIntoView({ block: "center" });
                }
              }}
            >
              <ArrowDown />
              Isi {next.label.toLowerCase()}
            </button>
            {key !== "name" && key !== "price" && !issues[key] && (
              <button
                type="button"
                className="link"
                onClick={() => confirmZero(key)}
              >
                <Check />
                {key === "shrink"
                  ? "Tanpa susut"
                  : "Isi " + next.label.toLowerCase() + " Rp0"}
              </button>
            )}
          </div>
        )
      )}
    </section>
  );
}
