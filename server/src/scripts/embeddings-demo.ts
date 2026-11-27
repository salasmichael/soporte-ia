import { createEmbeddingProvider } from "../rag/index.js";
import { cosineSimilarity } from "../rag/similarity.js";

const frases = [
  "Quiero que me devuelvan mi dinero",
  "Política de reembolsos",
  "¿Cuánto demora el envío?",
  "Tiempo de entrega del pedido",
  "Teclado mecánico retroiluminado",
];

const provider = createEmbeddingProvider();
const vectores = await provider.embed(frases, "document");

console.log(`Dimensión de cada vector: ${vectores[0].length}`);
console.log(`Primeros 5 números de la frase 1: ${vectores[0].slice(0, 5).map((x) => x.toFixed(4))}\n`);

for (let i = 0; i < frases.length; i++) {
  for (let j = i + 1; j < frases.length; j++) {
    const s = cosineSimilarity(vectores[i], vectores[j]);
    console.log(`${s.toFixed(3)}  "${frases[i]}"  ↔  "${frases[j]}"`);
  }
}