"use client";
import { useEffect, useRef } from "react";
import { Check, Circle, LoaderCircle, ShieldCheck } from "lucide-react";
import { toolLabels, type Progress } from "@/lib/progress";
import { Pande } from "./shared";

export function AnalysisProgress({ progress: p }: { progress: Progress }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const task = p.saving
    ? "Menyimpan hasil analisis"
    : p.running.length
      ? p.running.map((t) => toolLabels[t]).join(" · ")
      : p.mode === "gemini"
        ? "Gemini memeriksa langkah berikutnya"
        : p.mode === "local"
          ? "Pande menghitung secara lokal"
          : "Menyiapkan data panen";
  return (
    <dialog
      className="analysisProgress"
      ref={dialog}
      aria-labelledby="analysis-title"
      onCancel={(e) => e.preventDefault()}
    >
      <div className="heading row">
        <Pande pose="thinking" />
        <div>
          <span className="kicker">
            {p.mode === "gemini"
              ? "Pande · Gemini"
              : p.mode === "local"
                ? "Pande · Mode lokal"
                : "PanenDeal"}
          </span>
          <h2 id="analysis-title">Pande memeriksa tawaran</h2>
        </div>
      </div>
      <div
        className="activeTask"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <LoaderCircle className="spin" />
        <span>{task}</span>
      </div>
      {p.plan.length > 0 && (
        <ol aria-label="Langkah analisis">
          {p.plan.map((tool) => {
            const finished = p.done.includes(tool),
              running = p.running.includes(tool);
            return (
              <li
                key={tool}
                className={finished ? "complete" : running ? "working" : ""}
                aria-current={running ? "step" : undefined}
              >
                {finished ? (
                  <Check />
                ) : running ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <Circle />
                )}
                <span>{toolLabels[tool]}</span>
                <small>
                  {finished ? "Selesai" : running ? "Diproses" : "Menunggu"}
                </small>
              </li>
            );
          })}
        </ol>
      )}
      <div className="row approvalNote">
        <ShieldCheck />
        <small>Pesan dan kesepakatan tetap menunggu persetujuanmu.</small>
      </div>
    </dialog>
  );
}
