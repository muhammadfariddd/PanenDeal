// The live channel contains tool identifiers and execution state only.
export const toolLabels = {
  calculate_net_income: "Hitung hasil bersih",
  get_bapanas_producer_price: "Periksa acuan Bapanas",
  compare_offers: "Bandingkan tawaran",
  simulate_counter: "Uji harga dan biaya",
  create_negotiation_proposal: "Siapkan usulan",
  get_farmer_history: "Lihat transaksi sebelumnya",
};
export type AgentTool = keyof typeof toolLabels;
export type Progress = {
  mode: "preparing" | "gemini" | "local";
  plan: AgentTool[];
  running: AgentTool[];
  done: AgentTool[];
  saving: boolean;
};
export type OnProgress = (snapshot: Progress) => void;
export const streamType = "application/x-ndjson";

export async function readAnalysis(response: Response, update: OnProgress) {
  const interrupted =
    "Koneksi terputus. Muat ulang untuk memeriksa apakah analisis sudah tersimpan.";
  if (!response.body) throw new Error(interrupted);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error(interrupted);
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === "progress") update(event.progress);
        else if (event.type === "result") return event.result;
        else if (event.type === "error") throw new Error(event.message);
        else throw new Error(interrupted);
      }
    }
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError)
      throw new Error(interrupted);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
