const IDLE_EYES = { deepseek: [[0, 1, 2], 3], grok: [[7, 0, 1, 2], 3], claude: [[7, 0, 1, 2], 3], gpt: [[7, 0, 1, 2], 3], doubao: [[7, 0, 1], 2], glm: [[7, 0, 1, 2], 3] };
export function idleSeq(id) {
  if (id === "qwen") return [0, 7, 6, 5, 4, 5, 6, 7, 0, 7, 6, 5, 4, 5, 6, 7, 0, 1, 2, 4, 5, 6, 7];
  const e = IDLE_EYES[id];
  if (!e) return [0, 1, 2, 3, 4, 5, 6, 7];
  const [o, b] = e, back = o.slice(1, -1).reverse(), cyc = [...o, ...back];
  return [...cyc, ...cyc, ...cyc, ...o, b, o[o.length - 1], ...back];
}
